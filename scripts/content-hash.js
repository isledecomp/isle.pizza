import { createHash } from 'crypto';

export const contentHash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 12);
