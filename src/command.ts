import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

import logger from './logger/logger';
import handleAddCommand from './handlers/addCommand';
import handleListCommand from './handlers/listCommand';
import handleRemoveCommand from './handlers/removeCommand';
import handleListMonthCommand from './handlers/listMonthCommand';
import createPlatform from './platforms/factory';
import { BotCommand } from './platforms/types';
import PlatformVerificationError from './platforms/error';

async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  logger.clearContext();
  let requestVerified = false;
  let commandParsed = false;
  try {
    const platform = createPlatform();
    platform.verifyRequest(event);
    requestVerified = true;
    const command: BotCommand = platform.parseCommand(event);
    commandParsed = true;
    logger.setContext({
      command: command.command,
      userName: command.userName,
      channelId: command.channelId,
      userId: command.userId,
      text: command.text,
    });

    if (!command.userId || !command.channelId) {
      logger.warn('Missing required userId or channelId');
      return {
        statusCode: 400,
        body: 'Bad Request: Missing user or channel identifier',
      };
    }

    platform.setChannelId(command.channelId);

    switch (command.command) {
      case '/add':
        return await handleAddCommand(platform, command);
      case '/listall':
        return await handleListCommand(platform, command);
      case '/listmonth':
        return await handleListMonthCommand(platform, command);
      case '/remove':
        return await handleRemoveCommand(platform, command);
      default:
        logger.warn('No command');
        return await platform.createErrorResponse('Unknown command');
    }
  } catch (error) {
    if (error instanceof PlatformVerificationError) {
      logger.error('Error in platform verification', error);
      return {
        statusCode: 403,
        body: 'Reuquest Forbidden',
      };
    }

    if (requestVerified && !commandParsed && event.body) {
      logger.setContext({ rawBody: event.body });
    }

    logger.error('Error in command', error);
    return {
      statusCode: 500,
      body: 'Internal Server Error',
    };
  }
}

export default handler;
