import { APIGatewayProxyResult } from 'aws-lambda';
import handleListCommand from '../../src/handlers/listCommand';
import birthdayRepository from '../../src/repository/dynamodb';
import logger from '../../src/logger/logger';
import Platform from '../../src/platforms/platform';
import { BotCommand } from '../../src/platforms/types';
import { Birthday } from '../../src/repository/types';

jest.mock('../../src/repository/dynamodb', () => ({
  __esModule: true,
  default: {
    findAllByUserId: jest.fn(),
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
  command: '/listall',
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

describe('handleListCommand', () => {
  it('lists multiple birthdays grouped and sorted by month and day', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findAllByUserId as jest.Mock).mockResolvedValueOnce([
      makeBirthday('Charlie', '12', '19'),
      makeBirthday('Bob', '01', '19'),
      makeBirthday('Alice', '01', '02'),
    ]);

    await handleListCommand(platform, createCommand());

    expect(birthdayRepository.findAllByUserId).toHaveBeenCalledWith('user-1');
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      [
        '*January*\n- Alice: Jan 2\n- Bob: Jan 19',
        '*December*\n- Charlie: Dec 19',
      ].join('\n\n')
    );
  });

  it('lists a single birthday record', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findAllByUserId as jest.Mock).mockResolvedValueOnce([
      makeBirthday('Alice', '05', '09'),
    ]);

    await handleListCommand(platform, createCommand());

    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      '*May*\n- Alice: May 9'
    );
  });

  it('returns empty message when user has no birthday records', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findAllByUserId as jest.Mock).mockResolvedValueOnce([]);

    await handleListCommand(platform, createCommand());

    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      "🥸 You don't have any birthday records!"
    );
  });

  it('ignores extra text passed after /listall', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findAllByUserId as jest.Mock).mockResolvedValueOnce([
      makeBirthday('Alice', '05', '09'),
    ]);

    await handleListCommand(platform, createCommand('foo bar'));

    expect(birthdayRepository.findAllByUserId).toHaveBeenCalledWith('user-1');
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      '*May*\n- Alice: May 9'
    );
  });

  it('handles findAllByUserId rejection gracefully', async () => {
    const platform = createMockPlatform();
    const dbError = new Error('DynamoDB query failed');
    (birthdayRepository.findAllByUserId as jest.Mock).mockRejectedValueOnce(
      dbError
    );

    await handleListCommand(platform, createCommand());

    expect(logger.error).toHaveBeenCalledWith(
      'Error listing birthdays',
      dbError
    );
    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      'Failed to list birthdays. Please try again.'
    );
  });
});
