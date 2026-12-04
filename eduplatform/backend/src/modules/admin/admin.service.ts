import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UserRole } from '../../common/types/database.enums';
import { PrismaService } from '../../prisma/prisma.service';
import { VideoFilesService } from '../videos/video-files.service';
import { questionImageExists, removeQuestionImage } from './question-images';
import {
  CreateQuestionDto,
  CreateTestDto,
  CreateTopicDto,
  TestAdminFilterDto,
  UpdateQuestionDto,
  UpdateTestDto,
  UpdateTopicDto,
  UpdateUserDto,
  UserFilterDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService, private videoFiles: VideoFilesService) {}

  private async paginated<T>(
    page: number,
    limit: number,
    count: Promise<number>,
    items: Promise<T[]>,
  ) {
    const total = await count;
    return { items: await items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async dashboard() {
    const [users, tests, questions, attempts] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.test.count(),
      this.prisma.question.count(),
      this.prisma.testAttempt.count(),
    ]);

    return { users, tests, questions, attempts };
  }

  users(q: UserFilterDto) {
    const where: Prisma.UserWhereInput = {
      ...(q.role && { role: q.role }),
      ...(q.search && {
        OR: [
          { firstName: { contains: q.search } },
          { lastName: { contains: q.search } },
          { email: { contains: q.search } },
        ],
      }),
    };

    return this.paginated(
      q.page,
      q.limit,
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true,
          currentDifficulty: true,
          createdAt: true,
        },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async user(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        currentDifficulty: true,
        createdAt: true,
      },
    });

    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');
    return user;
  }

  async updateUser(id: string, dto: UpdateUserDto, actingUserId?: string) {
    const existing: any = await this.user(id);
    if (actingUserId === id && dto.role !== undefined && dto.role !== existing?.role) throw new BadRequestException("O‘z rolingizni o‘zgartirib bo‘lmaydi");
    const demotesAdmin = existing?.role === UserRole.ADMIN && dto.role !== undefined && dto.role !== UserRole.ADMIN;
    return this.prisma.$transaction(async (tx) => {
      if (demotesAdmin) await this.assertNotLastAdmin(tx);
      return tx.user.update({
        where: { id },
        data: dto,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true,
          currentDifficulty: true,
        },
      });
    });
  }

  async deleteUser(id: string) {
    const existing: any = await this.user(id);
    await this.prisma.$transaction(async (tx) => {
      if (existing?.role === UserRole.ADMIN) await this.assertNotLastAdmin(tx);
      await tx.user.delete({ where: { id } });
    });
    return { success: true };
  }

  private async assertNotLastAdmin(tx: Prisma.TransactionClient) {
    if ((await tx.user.count({ where: { role: UserRole.ADMIN } })) <= 1) throw new BadRequestException('Tizimda kamida bitta administrator qolishi kerak');
  }

  topics() {
    return this.prisma.topic.findMany({
      include: { _count: { select: { tests: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async topic(id: string) {
    const topic = await this.prisma.topic.findUnique({
      where: { id },
      include: { _count: { select: { tests: true } } },
    });

    if (!topic) throw new NotFoundException('Mavzu topilmadi');
    return topic;
  }

  async createTopic(dto: CreateTopicDto) {
    try {
      return await this.prisma.topic.create({ data: dto });
    } catch {
      throw new ConflictException('Bu mavzu nomi allaqachon mavjud');
    }
  }

  async updateTopic(id: string, dto: UpdateTopicDto) {
    await this.topic(id);
    try {
      return await this.prisma.topic.update({ where: { id }, data: dto });
    } catch {
      throw new ConflictException('Bu mavzu nomi allaqachon mavjud');
    }
  }

  async deleteTopic(id: string) {
    await this.topic(id);
    const uploads = await this.prisma.video.findMany({ where: { topicId: id, fileName: { not: null } }, select: { fileName: true } });
    const images = await this.questionImages({ test: { topicId: id } });
    await this.deleteGuarded(() => this.prisma.topic.delete({ where: { id } }), 'Bu mavzudagi testlarda urinishlar mavjud, mavzuni o‘chirib bo‘lmaydi');
    await Promise.all(uploads.map(video => this.videoFiles.remove(video.fileName)));
    await Promise.all(images.map((file) => removeQuestionImage(file)));
    return { success: true };
  }

  tests(q: TestAdminFilterDto) {
    const where: Prisma.TestWhereInput = {
      ...(q.topicId && { topicId: q.topicId }),
      ...(q.difficulty && { difficulty: q.difficulty }),
      ...(q.search && { title: { contains: q.search } }),
    };

    return this.paginated(
      q.page,
      q.limit,
      this.prisma.test.count({ where }),
      this.prisma.test.findMany({
        where,
        include: { topic: true, _count: { select: { questions: true } } },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async test(id: string) {
    const test = await this.prisma.test.findUnique({
      where: { id },
      include: {
        topic: true,
        questions: {
          orderBy: { order: 'asc' },
          include: { options: { orderBy: { order: 'asc' } } },
        },
      },
    });

    if (!test) throw new NotFoundException('Test topilmadi');
    return test;
  }

  async createTest(dto: CreateTestDto) {
    await this.topic(dto.topicId);
    return this.prisma.test.create({ data: dto });
  }

  async updateTest(id: string, dto: UpdateTestDto) {
    await this.test(id);
    await this.topic(dto.topicId);
    return this.prisma.test.update({ where: { id }, data: dto });
  }

  async deleteTest(id: string) {
    await this.test(id);
    const images = await this.questionImages({ testId: id });
    await this.deleteGuarded(() => this.prisma.test.delete({ where: { id } }), 'Bu testda urinishlar mavjud, uni o‘chirib bo‘lmaydi');
    await Promise.all(images.map((file) => removeQuestionImage(file)));
    return { success: true };
  }

  private validateOptions(dto: CreateQuestionDto) {
    const optionOrders = new Set(dto.options.map((option) => option.order));
    if (optionOrders.size !== dto.options.length) {
      throw new BadRequestException('Variant tartib raqamlari takrorlanmasligi kerak');
    }

    if (dto.options.filter((option) => option.isCorrect).length !== 1) {
      throw new BadRequestException('Aynan bitta togri javob bolishi kerak');
    }

    if (dto.imageFile && !questionImageExists(dto.imageFile)) {
      throw new BadRequestException('Savol rasmi topilmadi, rasmni qayta yuklang');
    }

    for (const option of dto.options) {
      if (!option.text.trim() && !option.imageFile) throw new BadRequestException('Har bir variantda matn yoki rasm bo‘lishi kerak');
      if (option.imageFile && !questionImageExists(option.imageFile)) throw new BadRequestException('Variant rasmi topilmadi, rasmni qayta yuklang');
    }
  }

  async createQuestion(testId: string, dto: CreateQuestionDto) {
    await this.test(testId);
    this.validateOptions(dto);
    const options = dto.options.map(({ text, order, isCorrect, imageFile }) => ({ text, order, isCorrect, imageFile: imageFile ?? null }));
    return this.orderGuarded(() => this.prisma.question.create({
      data: {
        testId,
        text: dto.text,
        imageFile: dto.imageFile ?? null,
        order: dto.order,
        points: dto.points ?? 1,
        options: { create: options },
      },
      include: { options: true },
    }));
  }

  /**
   * To'liq saqlash (PUT ma'nosida): savol matni, rasm, tartib, ball va variantlar ro'yxati to'liq almashtiriladi.
   * `id` berilgan variant joyida yangilanadi — talabalarning eski javoblari shu variantga bog'liq qoladi;
   * `id`siz variant yangi yaratiladi, ro'yxatda yo'q variant o'chiriladi.
   */
  async updateQuestion(id: string, dto: UpdateQuestionDto) {
    const question = await this.prisma.question.findUnique({ where: { id }, include: { options: { select: { id: true, imageFile: true } } } });
    if (!question) throw new NotFoundException('Savol topilmadi');

    this.validateOptions(dto);
    const ownIds = new Set(question.options.map((option) => option.id));
    const keptIds = dto.options.flatMap((option) => (option.id ? [option.id] : []));
    if (keptIds.some((optionId) => !ownIds.has(optionId)) || new Set(keptIds).size !== keptIds.length) {
      throw new BadRequestException('Javob varianti savolga tegishli emas');
    }
    const updated = await this.orderGuarded(() => this.prisma.$transaction(async (tx) => {
      await tx.answerOption.deleteMany({ where: { questionId: id, id: { notIn: keptIds } } });
      for (const { id: optionId, text, order, isCorrect, imageFile } of dto.options) {
        const data = { text, order, isCorrect, imageFile: imageFile ?? null };
        if (optionId) await tx.answerOption.update({ where: { id: optionId }, data });
        else await tx.answerOption.create({ data: { questionId: id, ...data } });
      }
      return tx.question.update({
        where: { id },
        data: {
          text: dto.text,
          imageFile: dto.imageFile ?? null,
          order: dto.order,
          points: dto.points ?? 1,
        },
        include: { options: { orderBy: { order: 'asc' } } },
      });
    }));
    const stillUsed = new Set([updated.imageFile, ...updated.options.map((option) => option.imageFile)]);
    const previous = [question.imageFile, ...question.options.map((option) => option.imageFile)];
    await Promise.all(previous.filter((file) => file && !stillUsed.has(file)).map((file) => removeQuestionImage(file)));
    return updated;
  }

  async deleteQuestion(id: string) {
    const question = await this.prisma.question.findUnique({ where: { id } });
    if (!question) throw new NotFoundException('Savol topilmadi');

    const images = await this.questionImages({ id });
    await this.deleteGuarded(() => this.prisma.question.delete({ where: { id } }), 'Bu savolga javoblar berilgan, uni o‘chirib bo‘lmaydi');
    await Promise.all(images.map((file) => removeQuestionImage(file)));
    return { success: true };
  }

  /** O'chiriladigan savollar va ularning variantlariga tegishli rasm fayllari (o'chirish muvaffaqiyatli bo'lgandan keyin tozalanadi). */
  private async questionImages(where: Prisma.QuestionWhereInput): Promise<string[]> {
    const rows = await this.prisma.question.findMany({ where, select: { imageFile: true, options: { select: { imageFile: true } } } });
    return rows.flatMap((row) => [row.imageFile, ...row.options.map((option) => option.imageFile)]).filter((file): file is string => !!file);
  }

  private async orderGuarded<T>(action: () => Promise<T>): Promise<T> {
    try { return await action(); } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('Bu tartib raqamli savol testda allaqachon bor');
      throw error;
    }
  }

  private async deleteGuarded(action: () => Promise<unknown>, message: string) {
    try { await action(); } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw new ConflictException(message);
      throw error;
    }
  }
}
