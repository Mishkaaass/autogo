import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { Server, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import WebSocket,{WebSocketServer} from 'ws';
import { Auth, User } from './auth';
import { Audience, receives, validOrigin } from './live-policy';
type Client={user:User;request:IncomingMessage;alive:boolean};
@Injectable()
export class Live implements OnModuleDestroy {
  private readonly server=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
  private readonly clients=new Map<WebSocket,Client>();
  private pending=0;
  private timer?:ReturnType<typeof setInterval>;
  private http?:Server;
  constructor(private readonly auth:Auth){}
  private upgrade=(req:IncomingMessage,socket:Duplex,head:Buffer)=>{
    socket.on('error',()=>socket.destroy());
    if(req.url!=='/api/live'||!validOrigin(req.headers.origin,req.headers.host)) {socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;}
    if(this.pending+this.clients.size>=64){socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');return;}
    this.pending++;
    const timeout=setTimeout(()=>socket.destroy(),6000);
    void this.auth.user(req).then(user=>{
      if(socket.destroyed||!socket.writable)return;
      if([...this.clients.values()].filter(c=>c.user.id===user.id).length>=8){socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');return;}
      this.server.handleUpgrade(req,socket,head,ws=>{
        const client:Client={user,request:req,alive:true};
        this.clients.set(ws,client);
        ws.on('pong',()=>{client.alive=true;});
        ws.on('message',()=>ws.close(1008,'Read-only channel'));
        ws.on('error',()=>ws.terminate());
        ws.on('close',()=>this.clients.delete(ws));
        this.send(ws,'ready');
      });
    }).catch(()=>{if(!socket.destroyed)socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');}).finally(()=>{clearTimeout(timeout);this.pending--;});
  };
  attach(http:Server){
    this.http=http;http.on('upgrade',this.upgrade);
    this.timer=setInterval(()=>{
      for(const [ws,client] of this.clients){
        if(!client.alive){ws.terminate();continue;}
        client.alive=false;ws.ping();
        void this.auth.user(client.request).then(u=>{if(u.id!==client.user.id||u.role!==client.user.role)ws.close(1008,'Session changed');}).catch(()=>ws.close(1008,'Session expired'));
      }
    },20000);this.timer.unref();
  }
  connectionCount():number { return this.clients.size; }
  private send(ws:WebSocket,type:'ready'|'invalidate'){
    if(ws.readyState!==WebSocket.OPEN)return;
    if(ws.bufferedAmount>16384){ws.terminate();return;}
    ws.send(JSON.stringify({type}),err=>{if(err)ws.terminate();});
  }
  // No order IDs, addresses or GPS are sent over the socket. Clients reload via authorized REST.
  invalidate(audience:Audience){
    for(const [ws,client] of this.clients)if(receives(client.user,audience))this.send(ws,'invalidate');
  }
  onModuleDestroy(){
    if(this.timer)clearInterval(this.timer);this.http?.off('upgrade',this.upgrade);
    for(const ws of this.clients.keys())ws.terminate();this.server.close();
  }
}
