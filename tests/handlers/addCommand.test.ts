import { APIGatewayProxyResult } from 'aws-lambda';
import handleAddCommand from '../../src/handlers/addCommand';
import birthdayRepository from '../../src/repository/dynamodb';
import logger from '../../src/logger/logger';
import Platform from '../../src/platforms/platform';
import { BotCommand } from '../../src/platforms/types';

jest.mock('../../src/repository/dynamodb', () => ({
  __esModule: true,
  default: {
    findByKey: jest.fn(),
    upsert: jest.fn(),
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
  command: '/add',
  text,
  channelId: 'chat-1',
});

describe('handleAddCommand', () => {
  it('adds a valid single-word name and date', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );
    (birthdayRepository.upsert as jest.Mock).mockResolvedValueOnce({});

    const res = await handleAddCommand(platform, createCommand('Alice #12-19'));

    expect(birthdayRepository.findByKey).toHaveBeenCalledWith(
      'user-1',
      'Alice'
    );
    expect(birthdayRepository.upsert).toHaveBeenCalledWith({
      name: 'Alice',
      userId: 'user-1',
      month: '12',
      day: '19',
      userName: 'bryanhce',
      channelId: 'chat-1',
    });
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      "🎉 Alice's birthday has been added for 12-19!"
    );
    expect(res.statusCode).toBe(200);
  });

  it('adds a valid multi-word name', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );
    (birthdayRepository.upsert as jest.Mock).mockResolvedValueOnce({});

    await handleAddCommand(platform, createCommand('Alice Bob #01-05'));

    expect(birthdayRepository.findByKey).toHaveBeenCalledWith(
      'user-1',
      'Alice Bob'
    );
    expect(birthdayRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Alice Bob', month: '01', day: '05' })
    );
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      "🎉 Alice Bob's birthday has been added for 01-05!"
    );
  });

  it('accepts leap day 02-29', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );
    (birthdayRepository.upsert as jest.Mock).mockResolvedValueOnce({});

    await handleAddCommand(platform, createCommand('Alice #02-29'));

    expect(birthdayRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ month: '02', day: '29' })
    );
    expect(platform.createSuccessResponse).toHaveBeenCalledWith(
      "🎉 Alice's birthday has been added for 02-29!"
    );
  });

  it('trims extra whitespace around name, month, and day', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );
    (birthdayRepository.upsert as jest.Mock).mockResolvedValueOnce({});

    await handleAddCommand(
      platform,
      createCommand('  Alice Bob  #  01 - 05  ')
    );

    expect(birthdayRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Alice Bob', month: '01', day: '05' })
    );
    expect(platform.createSuccessResponse).toHaveBeenCalled();
  });

  it.each([
    '',
    '#12-19',
    '   #12-19',
    'Alice 12-19',
    'Alice #12 #19',
    'Alice #1219',
    'Alice #12-',
    'Alice #-19',
    'Alice #12-19-2000',
  ])(
    'returns format error without calling DB for invalid input: %j',
    async (text) => {
      const platform = createMockPlatform();

      await handleAddCommand(platform, createCommand(text));

      expect(platform.createErrorResponse).toHaveBeenCalledWith(
        'Invalid format. Use `/add name #MM-DD`'
      );
      expect(birthdayRepository.findByKey).not.toHaveBeenCalled();
      expect(birthdayRepository.upsert).not.toHaveBeenCalled();
    }
  );

  it.each([
    'Alice #1-2',
    'Alice #ab-cd',
    'Alice #13-01',
    'Alice #00-10',
    'Alice #02-30',
    'Alice #04-31',
  ])(
    'returns date error without calling DB for invalid date: %j',
    async (text) => {
      const platform = createMockPlatform();

      await handleAddCommand(platform, createCommand(text));

      expect(platform.createErrorResponse).toHaveBeenCalledWith(
        'Invalid birthday date. Follow #MM-DD'
      );
      expect(birthdayRepository.findByKey).not.toHaveBeenCalled();
      expect(birthdayRepository.upsert).not.toHaveBeenCalled();
    }
  );

  it('returns error without upserting when birthday already exists', async () => {
    const platform = createMockPlatform();
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce({
      userId: 'user-1',
      name: 'Alice',
      month: '12',
      day: '19',
      userName: 'bryanhce',
      channelId: 'chat-1',
    });

    await handleAddCommand(platform, createCommand('Alice #12-19'));

    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      'Birthday for Alice is already registered.'
    );
    expect(birthdayRepository.upsert).not.toHaveBeenCalled();
  });

  it('handles findByKey rejection gracefully', async () => {
    const platform = createMockPlatform();
    const dbError = new Error('ValidationException');
    (birthdayRepository.findByKey as jest.Mock).mockRejectedValueOnce(dbError);

    await handleAddCommand(platform, createCommand('Alice #12-19'));

    expect(logger.error).toHaveBeenCalledWith('Error adding birthday', dbError);
    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      'Failed to add birthday. Please try again.'
    );
    expect(birthdayRepository.upsert).not.toHaveBeenCalled();
  });

  it('handles upsert rejection gracefully', async () => {
    const platform = createMockPlatform();
    const dbError = new Error('DynamoDB write failed');
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );
    (birthdayRepository.upsert as jest.Mock).mockRejectedValueOnce(dbError);

    await handleAddCommand(platform, createCommand('Alice #12-19'));

    expect(logger.error).toHaveBeenCalledWith('Error adding birthday', dbError);
    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      'Failed to add birthday. Please try again.'
    );
  });

  it('catches errors if createSuccessResponse throws after upsert', async () => {
    const platform = createMockPlatform();
    const sendError = new Error('Telegram API error');
    (birthdayRepository.findByKey as jest.Mock).mockResolvedValueOnce(
      undefined
    );
    (birthdayRepository.upsert as jest.Mock).mockResolvedValueOnce({});
    platform.createSuccessResponse.mockRejectedValueOnce(sendError);

    await handleAddCommand(platform, createCommand('Alice #12-19'));

    expect(logger.error).toHaveBeenCalledWith(
      'Error adding birthday',
      sendError
    );
    expect(platform.createErrorResponse).toHaveBeenCalledWith(
      'Failed to add birthday. Please try again.'
    );
  });
});
