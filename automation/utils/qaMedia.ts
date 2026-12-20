import type { Page } from '@playwright/test';
import { build } from 'esbuild';
import path from 'node:path';
import sharp from 'sharp';
import { tag } from './qa';

// Render only local UI modules in an isolated browser. No deployed admin route or remote API.
export async function mediaFixture(page: Page, component: 'gallery' | 'product' | 'orders') {
    const name = tag();
    const png = await sharp({create:{width:24,height:24,channels:3,background:'green'}}).png().toBuffer();
    const root = path.resolve(__dirname,'../..');
    const entry = component === 'product' ? '@/components/admin/ProductForm' : '@/app/(dashboard)/admin/'+component+'/page';
    const bundle = await build({
        stdin:{contents:`
            import {createRoot} from 'react-dom/client'
            import Component from '${entry}'
            import {Toaster} from 'react-hot-toast'
            createRoot(document.querySelector('main')).render(<><Component/><Toaster/></>)
        `,loader:'tsx',resolveDir:root},
        bundle:true,write:false,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
        plugins:[{name:'local-view',setup(b) {
            b.onResolve({filter:/^(next\/(navigation|link|image)|@\/components\/layout\/Header)$/},
                args=>({path:args.path,namespace:'view'}));
            b.onLoad({filter:/.*/,namespace:'view'},args=>({
                contents:'export const useRouter=()=>({push:()=>{}}); export default '+
                    (args.path==='next/image'?'"img"':args.path==='next/link'?'"a"':'()=>null'),
            }));
        }}],
    });
    const writes: string[] = [];
    const queries: string[] = [];
    await page.route('**/*', async route => {
        const req=route.request();
        const url=new URL(req.url());
        if(url.origin!=='http://qa-auto.invalid') return route.abort();
        const endpoint=url.pathname;
        const method=req.method();
        if(method!=='GET') writes.push(method+' '+endpoint);
        if(endpoint==='/' || endpoint==='/admin/orders') return route.fulfill({contentType:'text/html',body:'<div id="root"></div><main></main>'});
        if(endpoint==='/api/orders'){
            const search=url.searchParams.get('search');
            const status=url.searchParams.get('status');
            const number=Number(url.searchParams.get('page'));
            queries.push(number+'-'+status);
            const orders = search ? [] : Array.from({length:number===2?1:10},(_,i)=>({
                orderNumber:name+'-'+number+'-'+i,createdAt:'2026-01-10',total:'31.50',currency:'INR',
                paymentStatus:'PENDING',status:status||'CONFIRMED',shippingAddress:{fullName:name},
            }));
            return route.fulfill({json:{orders,total:search?0:11,pages:search?0:2}});
        }
        if(endpoint==='/image.png') return route.fulfill({contentType:'image/png',body:png});
        if(endpoint==='/api/categories') return route.fulfill({json:{categories:[{id:'qa',nameEn:'Fruit',nameTa:'பழம்'}]}});
        if(endpoint==='/api/gallery' && method==='GET'){
            return route.fulfill({json:{images:[{id:name,alt:name,category:'farm',url:'/image.png',order:0}]}});
        }
        if(endpoint==='/api/products' && method==='POST') return route.fulfill({json:req.postDataJSON()});
        return route.abort();
    });
    const mount = async () => {
        await page.goto('http://qa-auto.invalid/');
        await page.addScriptTag({content:bundle.outputFiles[0].text});
    };
    if(component!=='orders') await mount();
    return {name, writes, queries, mount};
}
