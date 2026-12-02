import { PrismaClient } from '@hms/database';
const prisma = new PrismaClient();
prisma.$connect().then(() => console.log('Connected')).catch(e => console.log('Failed:', e.message)).finally(() => process.exit(0));
