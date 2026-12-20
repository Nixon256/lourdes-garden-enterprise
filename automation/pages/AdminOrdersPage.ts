import { expect } from '@playwright/test';
import { BasePage } from './BasePage';

export class AdminOrdersPage extends BasePage {
    async load(action:()=>Promise<unknown>) {
        const [response] = await Promise.all([
            this.page.waitForResponse(res=>new URL(res.url()).pathname==='/api/orders' && res.request().method()==='GET'),
            action(),
        ]);
        expect(response.status()).toBe(200);
        const {pages,orders} = await response.json();
        expect(orders.length).toBeLessThanOrEqual(10);
        await expect(this.page.locator('tbody tr')).toHaveCount(orders.length);
        return {pages,orders};
    }

    async verify(search:string, open:()=>Promise<unknown> = ()=>this.page.goto('/admin/orders')) {
        const initial = await this.load(open);
        await expect(this.page.getByRole('heading',{name:'Manage Orders'})).toBeVisible();
        if(initial.pages>1) {
            await this.load(()=>this.page.getByRole('button',{name:'Next'}).click());
            await expect(this.page.getByRole('button',{name:'Previous'})).toBeEnabled();
        }
        const filtered = await this.load(()=>this.page.locator('main select').selectOption('PENDING'));
        expect(filtered.orders.every((row:{status:string})=>row.status==='PENDING')).toBe(true);
        await this.load(()=>this.page.getByRole('searchbox').fill(search));
        await expect(this.page.getByText('No orders found')).toBeVisible();
        return initial.pages;
    }
}
