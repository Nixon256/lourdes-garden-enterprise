import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, origin } from './qa';

type Role = 'ADMIN' | 'CUSTOMER';
const sessions = new WeakMap<Page,string>();

// Playwright's APIRequestContext omits Secure cookies on HTTP loopback.
// Send only the application's verified session to the fixed proxy, never follow redirects.
export function qaApi(page:Page) {
    const cookie=sessions.get(page);
    if(!cookie) throw new Error('QA session required');
    const send=async(method:string,path:string,data?:unknown)=>{
        const url=new URL(path,origin);
        if(url.origin!==origin || !url.pathname.startsWith('/api/')) throw new Error('QA API only');
        const res=await fetch(url,{method,redirect:'manual',headers:{cookie,'Content-Type':'application/json'},
            body:data===undefined?undefined:JSON.stringify(data)});
        return {status:()=>res.status,ok:()=>res.ok,json:()=>res.json()};
    };
    type Options={maxRedirects:number,data?:unknown};
    return {
        get:(path:string,options:Options)=>send('GET',path,options.data),
        delete:(path:string,options:Options)=>send('DELETE',path,options.data),
    };
}
const file = resolve(__dirname,'../.env.local');
const local = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
function account(role: Role) {
    const key = 'QA_' + role + '_';
    return {
        email: process.env[key+'EMAIL'] || local[key+'EMAIL'],
        password: process.env[key+'PASSWORD'] || local[key+'PASSWORD'],
    };
}
export function configured(role:Role) {
    const c = account(role);
    return Boolean(c.email && c.password);
}

// Keep credentials out of browser actions, reporters and persisted storageState.
export async function authenticate(page: Page, role:Role) {
    const {email,password} = account(role);
    if (!email || !password) throw new Error('Missing QA-only account');
    let stage='csrf';
    try {
        const csrf = await fetch(origin+'/api/auth/csrf',{redirect:'error'});
        const {csrfToken} = await csrf.json();
        const cookie = csrf.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
        if (!csrf.ok || !csrfToken || !cookie) throw new Error();
        stage='credentials';
        const response = await fetch(origin+'/api/auth/callback/credentials',{
            method:'POST', redirect:'manual', headers:{cookie},
            body:new URLSearchParams({csrfToken,email,password,json:'true',callbackUrl:origin+'/'}),
        });
        const tokens = response.headers.getSetCookie().map(v=>v.split(';')[0])
            .filter(v=>/^(?:__Secure-)?next-auth\.session-token(?:\.\d+)?=.+/.test(v));
        if (!tokens.length) throw new Error();
        stage='session cookie';
        await page.context().addCookies(tokens.map(t=>({
            name:t.slice(0,t.indexOf('=')), value:t.slice(t.indexOf('=')+1),
            domain:new URL(origin).hostname, path:'/', httpOnly:true, secure:t.startsWith('__Secure-'), sameSite:'Lax',
        })));
        // Chromium supports Secure cookies on trusted loopback origins.
        stage='browser session';
        const session = await page.goto(origin+'/api/auth/session');
        if (!session?.ok()) throw new Error();
        const current = (await session.json()).user?.role;
        stage=current?'role':'missing session';
        expect(role==='ADMIN' ? ['SUPER_ADMIN','ADMIN'].includes(current) : current==='CUSTOMER').toBe(true);
        sessions.set(page,tokens.join('; '));
        page.once('close',()=>{sessions.delete(page);});
    } catch {
        throw new Error('QA login or role verification failed at '+stage);
    }
}
