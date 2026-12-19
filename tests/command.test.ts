import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import handler from '../src/command';
import createPlatform from '../src/platforms/factory';
import PlatformVerificationError from '../src/platforms/error';
import handleAddCommand from '../src/handlers/addCommand';
import handleListCommand from '../src/handlers/listCommand';
import handleListMonthCommand from '../src/handlers/listMonthCommand';
import handleRemoveCommand from '../src/handlers/removeCommand';
import logger from '../src/logger/logger';
import { BotCommand } from '../src/platforms/types';
import Platform from '../src/platforms/platform';

jest.mock('../src/platforms/factory');
jest.mock('../src/handlers/addCommand');
jest.mock('../src/handlers/listCommand');
jest.mock('../src/handlers/listMonthCommand');
jest.mock('../src/handlers/removeCommand');
jest.mock('../src/logger/logger', () => ({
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

const mockEvent = {} as APIGatewayProxyEvent;
const okResponse: APIGatewayProxyResult = { statusCode: 200, body: 'ok' };

const createMockPlatform = (command: BotCommand) =>
  ({
    verifyRequest: jest.fn(),
    parseCommand: jest.fn().mockReturnValue(command),
    setChannelId: jest.fn(),
    createErrorResponse: jest.fn(async (message: string) => ({
      statusCode: 200,
      body: message,
    })),
    createSuccessResponse: jest.fn(async (message: string) => ({
      statusCode: 200,
      body: message,
    })),
  }) as unknown as jest.Mocked<Platform>;

describe('command handler', () => {
  it.each([
    ['/add', handleAddCommand],
    ['/listall', handleListCommand],
    ['/listmonth', handleListMonthCommand],
    ['/remove', handleRemoveCommand],
  ])('routes %s to the matching handler', async (commandName, target) => {
    const command: BotCommand = {
      command: commandName,
      userId: 'user-1',
      userName: 'bryanhce',
      channelId: 'chat-1',
      text: 'sample',
    };
    const platform = createMockPlatform(command);
    (createPlatform as jest.Mock).mockReturnValueOnce(platform);
    (target as jest.Mock).mockResolvedValueOnce(okResponse);

    const result = await handler(mockEvent);

    expect(logger.clearContext).toHaveBeenCalledTimes(1);
    expect(logger.setContext).toHaveBeenCalledWith({
      command: commandName,
      userName: 'bryanhce',
      channelId: 'chat-1',
      userId: 'user-1',
      text: 'sample',
    });
    expect(platform.setChannelId).toHaveBeenCalledWith('chat-1');
    expect(target).toHaveBeenCalledWith(platform, command);
    expect(result).toBe(okResponse);
  });

  it.each(['/help', ''])(
    'returns Unknown command error for unrecognized command %j',
    async (commandName) => {
      const command: BotCommand = {
        command: commandName,
        userId: 'user-1',
        userName: 'bryanhce',
        channelId: 'chat-1',
        text: '',
      };
      const platform = createMockPlatform(command);
      (createPlatform as jest.Mock).mockReturnValueOnce(platform);

      const result = await handler(mockEvent);

      expect(logger.warn).toHaveBeenCalledWith('No command');
      expect(platform.createErrorResponse).toHaveBeenCalledWith(
        'Unknown command'
      );
      expect(result).toEqual({ statusCode: 200, body: 'Unknown command' });
    }
  );

  it('returns 403 when verifyRequest throws PlatformVerificationError without logging rawBody', async () => {
    const platform = createMockPlatform({
      command: '/add',
      userId: 'user-1',
      userName: 'bryanhce',
      channelId: 'chat-1',
      text: '',
    });
    const verificationError = new PlatformVerificationError('bad signature');
    platform.verifyRequest.mockImplementationOnce(() => {
      throw verificationError;
    });
    (createPlatform as jest.Mock).mockReturnValueOnce(platform);

    const result = await handler({
      body: '{"secret":"unverified"}',
    } as APIGatewayProxyEvent);

    expect(logger.setContext).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      'Error in platform verification',
      verificationError
    );
    expect(result.statusCode).toBe(403);
  });

  it('returns 500 and logs rawBody when parseCommand throws an unexpected error', async () => {
    const platform = createMockPlatform({
      command: '/add',
      userId: 'user-1',
      userName: 'bryanhce',
      channelId: 'chat-1',
      text: '',
    });
    const parseError = new Error('Malformed payload');
    platform.parseCommand.mockImplementationOnce(() => {
      throw parseError;
    });
    (createPlatform as jest.Mock).mockReturnValueOnce(platform);

    const result = await handler({
      body: '{invalid-json',
    } as APIGatewayProxyEvent);

    expect(logger.setContext).toHaveBeenCalledWith({
      rawBody: '{invalid-json',
    });
    expect(logger.error).toHaveBeenCalledWith('Error in command', parseError);
    expect(result).toEqual({
      statusCode: 500,
      body: 'Internal Server Error',
    });
  });

  it.each([
    { userId: '', channelId: 'chat-1' },
    { userId: 'user-1', channelId: '' },
  ])(
    'returns 400 without invoking handlers when identifier is missing (%j)',
    async ({ userId, channelId }) => {
      const platform = createMockPlatform({
        command: '/add',
        userId,
        userName: 'bryanhce',
        channelId,
        text: 'Alice #12-19',
      });
      (createPlatform as jest.Mock).mockReturnValueOnce(platform);

      const result = await handler(mockEvent);

      expect(logger.warn).toHaveBeenCalledWith(
        'Missing required userId or channelId'
      );
      expect(handleAddCommand).not.toHaveBeenCalled();
      expect(platform.setChannelId).not.toHaveBeenCalled();
      expect(result.statusCode).toBe(400);
    }
  );
});
