import { APIGatewayProxyResult } from 'aws-lambda';
import handleRemoveCommand from '../../src/handlers/removeCommand';
import birthdayRepository from '../../src/repository/dynamodb';
import logger from '../../src/logger/logger';
import Platform from '../../src/platforms/platform';
import { BotCommand } from '../../src/platforms/types';

jest.mock('../../src/repository/dynamodb', () => ({
  __esModule: true,
  default: {
    findByKey: jest.fn(),
    delete: jest.fn(),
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

const createCommand = (text: string): BotCommand => ({
  userId: 'user-1',
  userName: 'bryanhce',
  command: '/remove',
  text,
  channelId: 'chat-1',
});

describe('handleRemoveCommand', () => {
  it('deletes an existing single-word name', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce({
      userId: 'user-1',
      name: 'Alice',
      month: '12',
      day: '19',
      userName: 'bryanhce',
      channelId: 'chat-1',
    });
    (birthdayRepository.delete as jest.Mock).mockResolvedValueOnce({});

    await handleRemoveCommand(platform, createCommand('Alice'));

    expect(birthdayRepository.findByKey).toHaveBeenCalledWith(
      'user-1',
      'Alice'
    );
    expect(birthdayRepository.delete).toHaveBeenCalledWith('user-1', 'Alice');
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      "🚯 Deleted Alice's birthday"
    );
  });

  it('deletes an existing multi-word name', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce({
      userId: 'user-1',
      name: 'Alice Bob',
      month: '01',
      day: '05',
      userName: 'bryanhce',
      channelId: 'chat-1',
    });
    (birthdayRepository.delete as jest.Mock).mockResolvedValueOnce({});

    await handleRemoveCommand(platform, createCommand('Alice Bob'));

    expect(birthdayRepository.delete).toHaveBeenCalledWith(
      'user-1',
      'Alice Bob'
    );
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      "🚯 Deleted Alice Bob's birthday"
    );
  });

  it.each(['', '   \t  '])(
    'returns format error without calling DB for empty input: %j',
    async (text) => {
      const platform = createMockPlatform();

      await handleRemoveCommand(platform, createCommand(text));

      expect(platform.createErrorResponse).toHaveBeenCalledWith(
        'Invalid format. Use `/remove name`, name cannot be empty'
      );
      expect(birthdayRepository.findByKey).not.toHaveBeenCalled();
      expect(birthdayRepository.delete).not.toHaveBeenCalled();
    }
  );

  it('reports when record does not exist without calling delete', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );

    await handleRemoveCommand(platform, createCommand('Alice'));

    expect(birthdayRepository.delete).not.toHaveBeenCalled();
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      '🫠 Birthday for Alice does not exist...'
    );
  });

  it('trims leading and trailing whitespace before lookup and delete', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce({
      userId: 'user-1',
      name: 'Alice',
      month: '12',
      day: '19',
      userName: 'bryanhce',
      channelId: 'chat-1',
    });
    (birthdayRepository.delete as jest.Mock).mockResolvedValueOnce({});

    await handleRemoveCommand(platform, createCommand('  Alice  '));

    expect(birthdayRepository.findByKey).toHaveBeenCalledWith(
      'user-1',
      'Alice'
    );
    expect(birthdayRepository.delete).toHaveBeenCalledWith('user-1', 'Alice');
  });

  it('passes full text including date suffix as name when user includes #MM-DD', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );

    await handleRemoveCommand(platform, createCommand('Alice #12-19'));

    expect(birthdayRepository.findByKey).toHaveBeenCalledWith(
      'user-1',
      'Alice #12-19'
    );
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      '🫠 Birthday for Alice #12-19 does not exist...'
    );
  });

  it.each(["O'Brien", 'my_friend'])(
    'passes special characters in name unchanged: %s',
    async (name) => {
      const platform = createMockPlatform();
      (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce({
        userId: 'user-1',
        name,
        month: '05',
        day: '10',
        userName: 'bryanhce',
        channelId: 'chat-1',
      });
      (birthdayRepository.delete as jest.Mock).mockResolvedValueOnce({});

      await handleRemoveCommand(platform, createCommand(name));

      expect(birthdayRepository.findByKey).toHaveBeenCalledWith('user-1', name);
      expect(birthdayRepository.delete).toHaveBeenCalledWith('user-1', name);
    }
  );

  it('handles findByKey rejection gracefully', async () => {
    const platform = createMockPlatform();
    const dbError = new Error('DynamoDB read failed');
    (birthdayRepository.findByKey as jest.Mock).mockRejectedValueOnce(dbError);

    await handleRemoveCommand(platform, createCommand('Alice'));

    expect(logger.error).toHaveBeenCalledWith(
      'Error removing birthday',
      dbError
    );
    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      'Failed to remove birthday. Please try again.'
    );
    expect(birthdayRepository.delete).not.toHaveBeenCalled();
  });

  it('handles delete rejection gracefully', async () => {
    const platform = createMockPlatform();
    const dbError = new Error('DynamoDB delete failed');
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce({
      userId: 'user-1',
      name: 'Alice',
      month: '12',
      day: '19',
      userName: 'bryanhce',
      channelId: 'chat-1',
    });
    (birthdayRepository.delete as jest.Mock).mockRejectedValueOnce(dbError);

    await handleRemoveCommand(platform, createCommand('Alice'));

    expect(logger.error).toHaveBeenCalledWith(
      'Error removing birthday',
      dbError
    );
    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      'Failed to remove birthday. Please try again.'
    );
  });
});
