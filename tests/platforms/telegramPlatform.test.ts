import { APIGatewayProxyEvent } from 'aws-lambda';
import TelegramPlatform from '../../src/platforms/telegram/platform';

const makeEvent = (body: string | null): APIGatewayProxyEvent =>
  ({ body }) as APIGatewayProxyEvent;

describe('TelegramPlatform.parseCommand', () => {
  const platform = new TelegramPlatform();

  it('parses a standard message command', () => {
    const event = makeEvent(
      JSON.stringify({
        message: {
          chat: { id: 123 },
          from: { id: 456, username: 'alice' },
          text: '/add Alice #12-19',
        },
      })
    );

    expect(platform.parseCommand(event)).toEqual({
      userId: '456',
      userName: 'alice',
      command: '/add',
      text: 'Alice #12-19',
      channelId: '123',
    });
  });

  it('parses an edited_message update', () => {
    const event = makeEvent(
      JSON.stringify({
        edited_message: {
          chat: { id: 123 },
          from: { id: 456, username: 'alice' },
          text: '/remove Alice',
        },
      })
    );

    expect(platform.parseCommand(event)).toEqual({
      userId: '456',
      userName: 'alice',
      command: '/remove',
      text: 'Alice',
      channelId: '123',
    });
  });

  it('falls back to first_name when username is absent', () => {
    const event = makeEvent(
      JSON.stringify({
        message: {
          chat: { id: 123 },
          from: { id: 456, first_name: 'Alice' },
          text: '/listall',
        },
      })
    );

    expect(platform.parseCommand(event)).toEqual({
      userId: '456',
      userName: 'Alice',
      command: '/listall',
      text: '',
      channelId: '123',
    });
  });

  it('strips @botname suffix and lowercases mixed-case commands', () => {
    const event = makeEvent(
      JSON.stringify({
        message: {
          chat: { id: 123 },
          from: { id: 456, username: 'alice' },
          text: '  /Add@MyBirthdayBot   Bob #01-05  ',
        },
      })
    );

    expect(platform.parseCommand(event)).toEqual({
      userId: '456',
      userName: 'alice',
      command: '/add',
      text: 'Bob #01-05',
      channelId: '123',
    });
  });

  it('returns empty command for non-text messages like stickers or photos', () => {
    const event = makeEvent(
      JSON.stringify({
        message: {
          chat: { id: 123 },
          from: { id: 456, username: 'alice' },
        },
      })
    );

    expect(platform.parseCommand(event)).toEqual({
      userId: '456',
      userName: 'alice',
      command: '',
      text: '',
      channelId: '123',
    });
  });

  it('defaults missing chat.id and from.id to empty strings', () => {
    const event = makeEvent(
      JSON.stringify({
        message: {
          text: '/listall',
        },
      })
    );

    expect(platform.parseCommand(event)).toEqual({
      userId: '',
      userName: '',
      command: '/listall',
      text: '',
      channelId: '',
    });
  });

  it('throws when event.body is missing', () => {
    expect(() => platform.parseCommand(makeEvent(null))).toThrow(
      'Missing request body'
    );
  });

  it('throws on malformed JSON body', () => {
    expect(() => platform.parseCommand(makeEvent('{not-json'))).toThrow(
      SyntaxError
    );
  });

  it('throws when update lacks message and edited_message', () => {
    const event = makeEvent(JSON.stringify({ my_chat_member: {} }));

    expect(() => platform.parseCommand(event)).toThrow(
      'Invalid Telegram update format: missing message'
    );
  });
});
