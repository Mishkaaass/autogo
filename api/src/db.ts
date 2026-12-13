import { telemetry } from './telemetry';
import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';
@Injectable()
export class Db implements OnApplicationShutdown {
  private readonly pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
  constructor(){this.pool.on('error',()=>console.warn('Idle database connection failed'));}
  query<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []) { return telemetry.span('db.query',()=>this.pool.query<T>(sql,params)); }
  async tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    return telemetry.span('db.transaction',async()=>{
    const client=await this.pool.connect();
    let discard=false;
    try { await client.query('BEGIN'); const result=await fn(client); await client.query('COMMIT'); return result; }
    catch(e) { try { await client.query('ROLLBACK'); } catch { discard=true; } throw e; }
    finally { client.release(discard); }
    });
  }
  async onApplicationShutdown() { await this.pool.end(); }
}
