import logger from '../logger/logger';
import { Birthday } from '../repository/types';

export function parseAddCommand(
  text: string
): Pick<Birthday, 'name' | 'month' | 'day'> | null {
  // Expected format: "namePart1 namePartN #MM-DD"
  const parts = text.trim().split(/#/);
  if (parts.length !== 2) {
    logger.warn(`User input incorrect: ${text}`);
    return null;
  }

  const [namePart, datePart] = parts;
  const name = namePart.trim();
  const dateParts = datePart.split(/-/);
  if (!name || dateParts.length !== 2) {
    logger.warn(`User input incorrect: ${text}`);
    return null;
  }

  const [month, day] = dateParts.map((part) => part.trim());
  if (!month || !day) {
    logger.warn(`User input incorrect: ${text}`);
    return null;
  }

  return { name, month, day };
}

export function parseRemoveCommand(text: string): string {
  return text.trim();
}
