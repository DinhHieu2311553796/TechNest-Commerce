import app from './app.js';
import {env} from './config/env.js';
import {prisma} from './config/database.js';
import {expirePendingOrders} from './services/expiry-job.service.js';
const server=app.listen(env.PORT,()=>console.info(`TechNest API listening on http://localhost:${env.PORT}`));
const job=setInterval(()=>{void expirePendingOrders()},60_000);job.unref();
const shutdown=async()=>{clearInterval(job);server.close(async()=>{await prisma.$disconnect();process.exit(0)});};
process.on('SIGINT',()=>void shutdown());process.on('SIGTERM',()=>void shutdown());
