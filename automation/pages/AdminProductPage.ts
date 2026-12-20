import { expect } from '@playwright/test';
import { BasePage } from './BasePage';

export class AdminProductPage extends BasePage {
    field(name: string) { return this.page.locator('form [name="' + name + '"]'); }

    async fillProduct(name: string) {
        if (!name.startsWith('QA-AUTO-')) throw new Error('Test prefix required');
        for (const [key, value] of Object.entries({
            name, sku: name, nameTa: name + ' மிளகு', basePrice:'10.25', retailPrice:'15.75',
            currentStock:'17', lowStockAlert:'2', reorderPoint:'4', warehouse:name,
            metaTitle:name, metaDescription:name + ' description', keywords:name + ',pepper',
        })) await this.field(key).fill(value);
        await this.field('isFeatured').check();
        await this.field('status').selectOption('DRAFT');
    }

    async submit(edit=false, readBody=true) {
        const request = this.page.waitForResponse(r => new URL(r.url()).pathname.startsWith('/api/products')
            && r.request().method() === (edit ? 'PATCH' : 'POST'));
        await this.page.getByRole('button', {name:edit ? 'Save changes' : 'Add Product', exact:true}).click();
        const response = await request;
        expect(response.ok(), 'product save HTTP ' + response.status()).toBeTruthy();
        if (readBody) return response.json();
    }
}
