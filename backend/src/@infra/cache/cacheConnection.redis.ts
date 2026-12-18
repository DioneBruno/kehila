require("dotenv").config();
import { RedisClientType } from "redis";
import { ApiDate } from "src/@modules/shared/apiDate";
import { ConnectionCacheInterface } from "src/@modules/shared/connections/connectionCache.interface";

const SCRIPT_INCREMENTAR = `
local valor = redis.call('HINCRBY', KEYS[1], ARGV[1], ARGV[2])
if redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[3]) end
return valor`;

export class ConnectionCacheRedis implements ConnectionCacheInterface {
  constructor(readonly client: RedisClientType) {}
  async findKey(key: string): Promise<any> {
    const payload = await this.client.HGETALL(key);
    if (!payload) return null;
    if (JSON.stringify(payload) == "{}") return null;
    return payload;
  }

  async saveObject(key: string, object: object, expireSeconds: number): Promise<void> {
    if (!expireSeconds) expireSeconds = 5;
    for (let i = 0; i < Object.keys(object).length; i++) {
      const objectKey = Object.keys(object)[i];
      // Só pula ausentes: 0, false e "" são valores (um contador zerado precisa ser gravado).
      if (object[objectKey] === undefined || object[objectKey] === null) continue;
      await this.client.HSET(key, objectKey, object[objectKey]);
    }
    const time = Math.round(1000 * expireSeconds);
    const expireTime = ApiDate.timeToDate(ApiDate.nowTime() + time);
    await this.client.expireAt(key, new Date(expireTime));
  }

  async deleteKey(key: string): Promise<void> {
    await this.client.DEL(key);
  }

  async incrementar(key: string, campo: string, expireSecondsIfNew: number, por = 1): Promise<number> {
    // Um script Lua roda inteiro no Redis sem intercalar outros comandos: soma e validade num passo só.
    const resultado = await this.client.eval(SCRIPT_INCREMENTAR, {
      keys: [key],
      arguments: [campo, String(Math.trunc(por)), String(Math.max(1, Math.ceil(expireSecondsIfNew)))],
    });
    return Number(resultado);
  }
}
