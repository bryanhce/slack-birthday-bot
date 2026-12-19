import { APIGatewayProxyResult } from 'aws-lambda';
import handleListMonthCommand from '../../src/handlers/listMonthCommand';
import birthdayRepository from '../../src/repository/dynamodb';
import logger from '../../src/logger/logger';
import Platform from '../../src/platforms/platform';
import { BotCommand } from '../../src/platforms/types';
import { Birthday } from '../../src/repository/types';

jest.mock('../../src/repository/dynamodb', () => ({
  __esModule: true,
  default: {
    findByUserAndMonth: jest.fn(),
  },
}));

jest.mock('../../src/logger/logger', () => ({
  __esModule: true,
  default: {
    warn: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    setContext: jest.fn(),
    clearContext: jest.fn(),
  },
}));

const okResult = (body: string): APIGatewayProxyResult => ({
  statusCode: 200,
  body,
});

const createMockPlatform = () =>
  ({
    createSuccessResponse: jest.fn(async (msg: string) => okResult(msg)),
    createErrorResponse: jest.fn(async (msg: string) => okResult(msg)),
  }) as unknown as jest.Mocked<Platform>;

const createCommand = (text = ''): BotCommand => ({
  userId: 'user-1',
  userName: 'bryanhce',
  command: '/listmonth',
  text,
  channelId: 'chat-1',
});

const makeBirthday = (name: string, month: string, day: string): Birthday => ({
  userId: 'user-1',
  name,
  month,
  day,
  userName: 'bryanhce',
  channelId: 'chat-1',
});

describe('handleListMonthCommand', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('lists birthdays for the current month', async () => {
    jest.setSystemTime(new Date('2026-06-15T00:00:00Z'));
    const platform = createMockPlatform();
    (birthdayRepository.findByUserAndMonth as jest.Mock).mockResolvedValueOnce([
      makeBirthday('Bob', '06', '20'),
      makeBirthday('Alice', '06', '05'),
    ]);

    await handleListMonthCommand(platform, createCommand());

    expect(birthdayRepository.findByUserAndMonth).toHaveBeenCalledWith(
      'user-1',
      '06'
    );
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      '*June*\n- Alice: Jun 5\n- Bob: Jun 20'
    );
  });

  it('returns empty message when no birthdays exist for the current month', async () => {
    jest.setSystemTime(new Date('2026-06-15T00:00:00Z'));
    const platform = createMockPlatform();
    (birthdayRepository.findByUserAndMonth as jest.Mock).mockResolvedValueOnce(
      []
    );

    await handleListMonthCommand(platform, createCommand());

    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      "🥸 You don't have any birthdays for this month!"
    );
  });

  it.each([
    ['2026-01-15T00:00:00Z', '01'],
    ['2026-03-15T00:00:00Z', '03'],
    ['2026-12-15T00:00:00Z', '12'],
  ])(
    'passes zero-padded month for %s -> %s',
    async (isoDate, expectedMonth) => {
      jest.setSystemTime(new Date(isoDate));
      const platform = createMockPlatform();
      (
        birthdayRepository.findByUserAndMonth as jest.Mock
      ).mockResolvedValueOnce([]);

      await handleListMonthCommand(platform, createCommand());

      expect(birthdayRepository.findByUserAndMonth).toHaveBeenCalledWith(
        'user-1',
        expectedMonth
      );
    }
  );

  it('ignores extra text passed after /listmonth', async () => {
    jest.setSystemTime(new Date('2026-06-15T00:00:00Z'));
    const platform = createMockPlatform();
    (birthdayRepository.findByUserAndMonth as jest.Mock).mockResolvedValueOnce(
      []
    );

    await handleListMonthCommand(platform, createCommand('extra args'));

    expect(birthdayRepository.findByUserAndMonth).toHaveBeenCalledWith(
      'user-1',
      '06'
    );
  });

  it('handles findByUserAndMonth rejection gracefully', async () => {
    jest.setSystemTime(new Date('2026-06-15T00:00:00Z'));
    const platform = createMockPlatform();
    const dbError = new Error('DynamoDB query failed');
    (birthdayRepository.findByUserAndMonth as jest.Mock).mockRejectedValueOnce(
      dbError
    );

    await handleListMonthCommand(platform, createCommand());

    expect(logger.error).toHaveBeenCalledWith(
      'Error listing monthly birthdays',
      dbError
    );
    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      "Failed to list this month's birthdays. Please try again."
    );
  });
});
