import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AdminService } from './admin.service';

const fkError = () => new Prisma.PrismaClientKnownRequestError('FK', { code: 'P2003', clientVersion: 'x' });
const files = () => ({ remove: jest.fn().mockResolvedValue(undefined) });

describe('AdminService deletions of used content', () => {
  it('deleteQuestion returns 409 when answers reference the question', async () => {
    const prisma: any = { question: { findUnique: jest.fn().mockResolvedValue({ id: 'q1' }), findMany: jest.fn().mockResolvedValue([]), delete: jest.fn().mockRejectedValue(fkError()) } };
    await expect(new AdminService(prisma, files() as any).deleteQuestion('q1')).rejects.toThrow(ConflictException);
  });
  it('deleteTest returns 409 when attempts or answers reference it', async () => {
    const service = new AdminService({ test: { delete: jest.fn().mockRejectedValue(fkError()) }, question: { findMany: jest.fn().mockResolvedValue([]) } } as any, files() as any);
    jest.spyOn(service, 'test').mockResolvedValue({} as any);
    await expect(service.deleteTest('t1')).rejects.toThrow(ConflictException);
  });
});

describe('AdminService.deleteTopic removes uploaded video files', () => {
  const make = (deleteImpl: jest.Mock) => {
    const prisma: any = { video: { findMany: jest.fn().mockResolvedValue([{ fileName: 'a.mp4' }, { fileName: 'b.webm' }]) }, question: { findMany: jest.fn().mockResolvedValue([]) }, topic: { delete: deleteImpl } };
    const f = files();
    const service = new AdminService(prisma, f as any);
    jest.spyOn(service, 'topic').mockResolvedValue({} as any);
    return { service, prisma, f };
  };
  it('deletes the files after the topic is deleted', async () => {
    const { service, prisma, f } = make(jest.fn().mockResolvedValue({}));
    await expect(service.deleteTopic('t1')).resolves.toEqual({ success: true });
    expect(prisma.video.findMany.mock.calls[0][0].where).toEqual({ topicId: 't1', fileName: { not: null } });
    expect(f.remove.mock.calls.map(c => c[0]).sort()).toEqual(['a.mp4', 'b.webm']);
  });
  it('keeps the files and returns 409 when the topic cannot be deleted', async () => {
    const { service, f } = make(jest.fn().mockRejectedValue(fkError()));
    await expect(service.deleteTopic('t1')).rejects.toThrow(ConflictException);
    expect(f.remove).not.toHaveBeenCalled();
  });
});

describe('AdminService.updateUser self-protection', () => {
  const make = (existing: any = {}) => {
    const prisma: any = { user: { update: jest.fn().mockResolvedValue({}), count: jest.fn().mockResolvedValue(2) } };
    prisma.$transaction = jest.fn(async (fn: any) => fn(prisma));
    const service = new AdminService(prisma, files() as any);
    jest.spyOn(service, 'user').mockResolvedValue(existing);
    return { service, prisma };
  };
  it('rejects changing own role', async () => {
    const { service, prisma } = make();
    await expect(service.updateUser('u1', { role: 'STUDENT' } as any, 'u1')).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
  it('allows changing another user role', async () => {
    const { service, prisma } = make();
    await service.updateUser('u2', { role: 'TEACHER' } as any, 'u1');
    expect(prisma.user.update).toHaveBeenCalled();
  });
  it('allows editing own currentDifficulty', async () => {
    const { service, prisma } = make();
    await service.updateUser('u1', { currentDifficulty: 'HARD' } as any, 'u1');
    expect(prisma.user.update).toHaveBeenCalled();
  });
});

describe('AdminService last-admin protection', () => {
  const MESSAGE = 'Tizimda kamida bitta administrator qolishi kerak';
  const make = (role: string, admins: number) => {
    const tx: any = { user: { count: jest.fn().mockResolvedValue(admins), update: jest.fn().mockResolvedValue({}), delete: jest.fn().mockResolvedValue({}) } };
    const prisma: any = { user: { update: jest.fn(), delete: jest.fn(), count: jest.fn() }, $transaction: jest.fn(async (fn: any) => fn(tx)) };
    const service = new AdminService(prisma, files() as any);
    jest.spyOn(service, 'user').mockResolvedValue({ id: 'a1', role } as any);
    return { service, prisma, tx };
  };
  it('rejects demoting the last admin and writes nothing', async () => {
    const { service, tx, prisma } = make('ADMIN', 1);
    await expect(service.updateUser('a1', { role: 'TEACHER' } as any, 'other')).rejects.toThrow(new BadRequestException(MESSAGE));
    expect(tx.user.count).toHaveBeenCalledWith({ where: { role: 'ADMIN' } });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
  it('allows demoting one of two admins, writing through the transaction client', async () => {
    const { service, tx, prisma } = make('ADMIN', 2);
    await service.updateUser('a1', { role: 'TEACHER' } as any, 'other');
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'a1' }, data: { role: 'TEACHER' } }));
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
  it('does not count admins when the role stays ADMIN or the target is not an admin', async () => {
    const same = make('ADMIN', 1);
    await same.service.updateUser('a1', { role: 'ADMIN', firstName: 'X' } as any, 'other');
    expect(same.tx.user.update).toHaveBeenCalled();
    const student = make('STUDENT', 1);
    await student.service.updateUser('a1', { role: 'TEACHER' } as any, 'other');
    expect(student.tx.user.update).toHaveBeenCalled();
  });
  it('rejects deleting the last admin', async () => {
    const { service, tx } = make('ADMIN', 1);
    await expect(service.deleteUser('a1')).rejects.toThrow(new BadRequestException(MESSAGE));
    expect(tx.user.delete).not.toHaveBeenCalled();
  });
  it('allows deleting one of two admins', async () => {
    const { service, tx } = make('ADMIN', 2);
    await expect(service.deleteUser('a1')).resolves.toEqual({ success: true });
    expect(tx.user.delete).toHaveBeenCalledWith({ where: { id: 'a1' } });
  });
  it('allows deleting a non-admin without counting admins', async () => {
    const { service, tx } = make('STUDENT', 1);
    await expect(service.deleteUser('a1')).resolves.toEqual({ success: true });
    expect(tx.user.count).not.toHaveBeenCalled();
    expect(tx.user.delete).toHaveBeenCalled();
  });
});

describe('AdminService question images', () => {
  const dto = (imageFile?: string) => ({ text: 'Savol', order: 1, imageFile, options: [{ text: 'A', order: 1, isCorrect: true }, { text: 'B', order: 2, isCorrect: false }] });
  it('rejects a question whose image was never uploaded and writes nothing', async () => {
    const prisma: any = { question: { create: jest.fn() } };
    const service = new AdminService(prisma, files() as any);
    jest.spyOn(service, 'test').mockResolvedValue({} as any);
    await expect(service.createQuestion('t1', dto('0b4f5d3e-8f1c-4a0b-9c1d-2e3f4a5b6c7d.png') as any)).rejects.toThrow(BadRequestException);
    expect(prisma.question.create).not.toHaveBeenCalled();
  });
  it('stores null when the question has no image', async () => {
    const prisma: any = { question: { create: jest.fn().mockResolvedValue({ id: 'q1' }) } };
    const service = new AdminService(prisma, files() as any);
    jest.spyOn(service, 'test').mockResolvedValue({} as any);
    await service.createQuestion('t1', dto() as any);
    expect(prisma.question.create.mock.calls[0][0].data.imageFile).toBeNull();
  });
});

describe('AdminService.updateQuestion keeps existing options', () => {
  const make = (txOverrides: any = {}) => {
    const tx: any = {
      answerOption: { deleteMany: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}), create: jest.fn().mockResolvedValue({}) },
      question: { update: jest.fn().mockResolvedValue({ id: 'q1', imageFile: null, options: [] }) },
      ...txOverrides,
    };
    const prisma: any = { question: { findUnique: jest.fn().mockResolvedValue({ id: 'q1', imageFile: null, options: [{ id: 'o1' }, { id: 'o2' }, { id: 'o3' }] }) }, $transaction: jest.fn((fn: any) => fn(tx)) };
    return { service: new AdminService(prisma, files() as any), prisma, tx };
  };
  const dto = (options: any[]) => ({ text: 'Yangi matn', order: 2, points: 3, options });

  it('updates kept options in place, creates new ones and deletes only the removed ones', async () => {
    const { service, tx } = make();
    await service.updateQuestion('q1', dto([{ id: 'o2', text: 'B', order: 1, isCorrect: true }, { id: 'o1', text: 'A', order: 2, isCorrect: false }, { text: 'Yangi', order: 3, isCorrect: false }]) as any);
    expect(tx.answerOption.deleteMany).toHaveBeenCalledWith({ where: { questionId: 'q1', id: { notIn: ['o2', 'o1'] } } });
    expect(tx.answerOption.update.mock.calls.map((c: any) => [c[0].where.id, c[0].data])).toEqual([['o2', { text: 'B', order: 1, isCorrect: true, imageFile: null }], ['o1', { text: 'A', order: 2, isCorrect: false, imageFile: null }]]);
    expect(tx.answerOption.create).toHaveBeenCalledWith({ data: { questionId: 'q1', text: 'Yangi', order: 3, isCorrect: false, imageFile: null } });
    expect(tx.question.update.mock.calls[0][0].data).toEqual({ text: 'Yangi matn', imageFile: null, order: 2, points: 3 });
  });

  it('rejects an option id from another question and changes nothing', async () => {
    const { service, prisma } = make();
    await expect(service.updateQuestion('q1', dto([{ id: 'boshqa', text: 'A', order: 1, isCorrect: true }, { text: 'B', order: 2, isCorrect: false }]) as any)).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns 409 when the order number is already taken', async () => {
    const taken = new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' });
    const { service } = make({ question: { update: jest.fn().mockRejectedValue(taken) } });
    await expect(service.updateQuestion('q1', dto([{ id: 'o1', text: 'A', order: 1, isCorrect: true }, { id: 'o2', text: 'B', order: 2, isCorrect: false }]) as any)).rejects.toThrow(ConflictException);
  });
});

describe('AdminService option images', () => {
  const image = (n: number) => `0b4f5d3e-8f1c-4a0b-9c1d-2e3f4a5b6c7${n}.png`;
  it('rejects an option with neither text nor image and writes nothing', async () => {
    const prisma: any = { question: { create: jest.fn() } };
    const service = new AdminService(prisma, files() as any);
    jest.spyOn(service, 'test').mockResolvedValue({} as any);
    await expect(service.createQuestion('t1', { text: 'S', order: 1, options: [{ text: '  ', order: 1, isCorrect: true }, { text: 'B', order: 2, isCorrect: false }] } as any)).rejects.toThrow(BadRequestException);
    expect(prisma.question.create).not.toHaveBeenCalled();
  });
  it('rejects an option image that was never uploaded', async () => {
    const prisma: any = { question: { create: jest.fn() } };
    const service = new AdminService(prisma, files() as any);
    jest.spyOn(service, 'test').mockResolvedValue({} as any);
    await expect(service.createQuestion('t1', { text: 'S', order: 1, options: [{ text: '', imageFile: image(1), order: 1, isCorrect: true }, { text: 'B', order: 2, isCorrect: false }] } as any)).rejects.toThrow(BadRequestException);
    expect(prisma.question.create).not.toHaveBeenCalled();
  });
  it('deletes images of removed or replaced options after saving, keeps the ones still used', async () => {
    const removed = jest.spyOn(require('./question-images'), 'removeQuestionImage').mockResolvedValue(undefined);
    const tx: any = { answerOption: { deleteMany: jest.fn(), update: jest.fn(), create: jest.fn() }, question: { update: jest.fn().mockResolvedValue({ id: 'q1', imageFile: null, options: [{ imageFile: null }, { imageFile: image(2) }] }) } };
    const prisma: any = { question: { findUnique: jest.fn().mockResolvedValue({ id: 'q1', imageFile: null, options: [{ id: 'o1', imageFile: image(1) }, { id: 'o2', imageFile: image(2) }, { id: 'o3', imageFile: image(3) }] }) }, $transaction: jest.fn((fn: any) => fn(tx)) };
    await new AdminService(prisma, files() as any).updateQuestion('q1', { text: 'S', order: 1, options: [{ id: 'o1', text: 'A', order: 1, isCorrect: true }, { id: 'o2', text: 'B', order: 2, isCorrect: false }] } as any);
    expect(removed.mock.calls.map(c => c[0]).sort()).toEqual([image(1), image(3)]);
    removed.mockRestore();
  });
});
