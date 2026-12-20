import { authenticate, configured, qaApi } from '../utils/qaAccount';
import { AdminOrdersPage } from '../pages/AdminOrdersPage';
import { mediaFixture } from '../utils/qaMedia';
import { AdminProductPage } from '../pages/AdminProductPage';
import { test, expect, checkWidth, tag, origin } from '../utils/qa';
import { HomePage } from '../pages/HomePage';
import { GalleryPage } from '../pages/GalleryPage';
import { ProductsPage } from '../pages/ProductsPage';
import { ContactPage } from '../pages/ContactPage';
import type { Page } from '@playwright/test';

async function loaded(page: Page, path: string, reload = false) {
    const endpoint = path === '/gallery' ? '/api/gallery' : path === '/contact' ? '/api/auth/session' : '/api/products';
    const [response] = await Promise.all([
        page.waitForResponse(r => new URL(r.url()).pathname === endpoint),
        reload ? page.reload() : page.goto(path),
    ]);
    expect(response.status()).toBe(200);
    await response.finished();
    await page.evaluate(() => document.fonts.ready.then(() => true));
}

test('LIVE guest admin URLs redirect to login', async ({ request }) => {
    for (const path of ['dashboard','orders','gallery','products','products/new','products/QA-AUTO-none/edit']) {
        const res = await request.get('/admin/' + path, {maxRedirects:0});
        expect([302,303,307,308], path).toContain(res.status());
        const login = new URL(res.headers().location, origin);
        expect(login.pathname).toBe('/login');
        expect(login.origin).toBe(origin);
    }
});

test('LIVE anonymous APIs withhold restricted data', async ({request}) => {
    for (const path of ['orders','contact','products/QA-AUTO-none','products?status=DRAFT']) {
        const res = await request.get('/api/' + path, {maxRedirects:0});
        expect([401,403], path).toContain(res.status());
    }
    const session = await request.get('/api/auth/session', {maxRedirects:0});
    expect(session.status()).toBe(200);
    expect(Boolean((await session.json()).user)).toBe(false);
});

test('LIVE login page displays credentials form', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('input[type=email]')).toBeVisible();
    await expect(page.locator('input[type=password]')).toBeVisible();
    await expect(page.locator('button[type=submit]')).toBeEnabled();
});

test('LIVE catalog active filter, pagination, category and pricing contract', async ({request}) => {
    const get = async (path:string) => {
        const res = await request.get('/api/' + path, {maxRedirects:0});
        expect(res.status()).toBe(200);
        return res.json();
    };
    const {categories} = await get('categories');
    expect(categories.length).toBeGreaterThan(0);
    const first = await get('products?status=ACTIVE&limit=2&page=1');
    expect(first.products.length).toBeGreaterThan(0);
    for (const product of first.products) {
        expect(product.status).toBe('ACTIVE');
        expect(Number(product.retailPrice)).toBeGreaterThan(0);
        expect(Boolean(product.slug && product.sku && product.name)).toBe(true);
        expect(categories.some((c:{id:string})=>c.id===product.categoryId)).toBe(true);
        expect(['totalRevenue','wholesalePrice','exportPrice'].some(k => k in product)).toBe(false);
    }
    expect(first.pagination.totalPages).toBeGreaterThan(1);
    const second = await get('products?status=ACTIVE&limit=2&page=2');
    expect(second.pagination.page).toBe(2);
    expect(second.products.length).toBeGreaterThan(0);
    const ids = new Set(first.products.map((p:{id:string})=>p.id));
    expect(second.products.some((p:{id:string})=>ids.has(p.id))).toBe(false);
    expect((await get('products?search=' + tag())).products).toHaveLength(0);
});

test('LIVE public product search and reset', async ({page}) => {
    const products = new ProductsPage(page);
    await products.goto();
    await expect(products.heroSection).toBeVisible();
    const cards = page.locator('[data-testid^="product-article-"]');
    await expect(cards.first()).toBeAttached();
    const initial = await cards.count();
    const search = page.locator('input[type=text][placeholder]').first();
    await search.fill(tag());
    await expect(cards).toHaveCount(0);
    await search.clear();
    await expect(cards).toHaveCount(initial);
});

test('LIVE gallery opens, advances and closes', async ({page}) => {
    const gallery = new GalleryPage(page);
    await gallery.goto();
    await expect(gallery.heroSection).toBeVisible();
    await expect(gallery.getGalleryItem(1)).toBeAttached();
    await gallery.openLightbox(0);
    await expect(gallery.lightboxModal).toBeVisible();
    const initial = await gallery.lightboxCounter.innerText();
    await gallery.lightboxNext.click();
    await expect(gallery.lightboxCounter).not.toHaveText(initial);
    await gallery.closeLightbox();
    await expect(gallery.lightboxModal).toBeHidden();
});

test('LIVE English Tamil language and theme persist after reload', async ({page}) => {
    const home = new HomePage(page);
    await loaded(page, '/');
    await expect(home.languageToggle).toHaveText('ENGLISH');
    const title = home.heroSection.locator('h1');
    await expect(title).toBeVisible();
    const original = await title.innerText();
    await home.languageToggle.click();
    await expect(home.languageToggle).toHaveText('தமிழ்');
    await expect(title).toContainText(/[\u0b80-\u0bff]/);
    await home.toggleTheme();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await loaded(page, '/', true);
    await expect(home.languageToggle).toHaveText('தமிழ்');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await home.languageToggle.click();
    await home.toggleTheme();
    await loaded(page, '/', true);
    await expect(home.languageToggle).toHaveText('ENGLISH');
    await expect(title).toHaveText(original);
    await expect(page.locator('html')).toHaveClass(/light/);
});

test('LIVE contact validation blocks invalid input before submission', async ({page}) => {
    let sent = 0;
    page.on('request', r => { if (r.url() === origin + '/api/contact' && r.method() === 'POST') sent++; });
    const contact = new ContactPage(page);
    await contact.goto();
    await expect(page.getByTestId('language-toggle-button')).toBeVisible();
    await contact.fillForm({email:'invalid',phone:'123'});
    await contact.submit();
    for (const key of ['name','email','phone','message']) await expect(contact.getErrorLocator(key)).toBeVisible();
    expect(sent).toBe(0);
});

for (const [label,width,height] of [['desktop',1440,900],['tablet',768,1024],['mobile',390,844]] as const) {
    test('LIVE responsive navigation and public pages ' + label, async ({page}) => {
        await page.setViewportSize({width,height});
        const home = new HomePage(page);
        await loaded(page, '/');
        await expect(home.heroSection).toBeVisible();
        await checkWidth(page);
        if(width < 768){
            await home.openMobileMenu();
            await expect(page.getByTestId('header-mobile-nav-link-products')).toBeVisible();
            await expect(home.languageToggle.filter({visible:true})).toBeVisible();
        } else await expect(home.navLinkProducts).toBeVisible();
        for (const path of ['products','gallery','contact']) {
            await test.step(path, async () => {
                await loaded(page, '/'+path);
                await expect(page.getByTestId(path==='contact'?'contact-form':path+'-hero-section')).toBeVisible();
                await checkWidth(page);
            });
        }
    });
}

test('LIVE checkout is unavailable and redirects to enquiries', async ({request}) => {
    const res=await request.get('/checkout',{maxRedirects:0});
    expect([307,308]).toContain(res.status());
    expect(new URL(res.headers().location,origin).pathname).toBe('/contact');
    const blocked=await request.post('/api/orders',{data:{items:[]},maxRedirects:0});
    expect(blocked.status()).toBe(403);
});

test('MOCK contact success UI with intercepted API and no Resend delivery', async ({page}) => {
    const contact = new ContactPage(page);
    const name = tag();
    let calls = 0;
    await page.route(origin + '/api/contact', async route => {
        if (route.request().method() === 'POST' && route.request().postDataJSON().name === name) calls++;
        await route.fulfill({status:200, json:{success:true}});
    });
    await contact.goto();
    await expect(page.getByTestId('language-toggle-button')).toBeVisible();
    await contact.fillForm({name,email:name+'@example.invalid',phone:'9000000000',message:name+' mock contact enquiry'});
    await contact.subjectSelect.selectOption({index:1});
    await contact.submit();
    await expect(contact.successHeading).toBeVisible();
    expect(calls).toBe(1);
});

test('MOCK product form preserves non-media fields with uploads disabled',async({page})=>{
    const model=new AdminProductPage(page);
    const mock=await mediaFixture(page,'product');
    await expect(page.getByText('Image changes are unavailable.')).toBeVisible();
    await expect(page.locator('input[type=file]')).toHaveCount(0);
    await model.fillProduct(mock.name);
    const product=await model.submit();
    expect(product).toMatchObject({sku:mock.name,metaTitle:mock.name,isFeatured:true,currentStock:'17'});
    expect(product).not.toHaveProperty('primaryImage');
    expect(mock.writes).toEqual(['POST /api/products']);
});

test('MOCK gallery retains existing images without mutation controls',async({page})=>{
    const mock=await mediaFixture(page,'gallery');
    await expect(page.getByText('Image changes are unavailable.')).toBeVisible();
    await expect(page.getByText(mock.name,{exact:true})).toBeVisible();
    await expect(page.locator('input[type=file]')).toHaveCount(0);
    await expect(page.getByRole('button',{name:/Delete|Edit|Upload/i})).toHaveCount(0);
    expect(mock.writes).toEqual([]);
});

test('MOCK orders table, next page, pending filter and empty search', async ({page})=>{
    const mock=await mediaFixture(page,'orders');
    await new AdminOrdersPage(page).verify(tag(),mock.mount);
    expect(mock.queries).toEqual(['1-','2-','1-PENDING','1-PENDING']);
});

test('LIVE [private] customer login and admin denial',async({page})=>{
    test.skip(!configured('CUSTOMER'),'Blocked: QA customer account unavailable');
    await authenticate(page,'CUSTOMER');
    for(const url of ['/api/contact','/api/orders','/api/products/QA-AUTO-none']){
        const res=await qaApi(page).get(url,{maxRedirects:0});
        expect(res.status()).toBe(403);
    }
    await page.goto('/admin/orders');
    await expect(page).toHaveURL(origin+'/');
});

test.describe('LIVE [private] administrator',()=>{
    test.beforeEach(async({page})=>{
        test.skip(!configured('ADMIN'),'Blocked: QA administrator account unavailable');
        await authenticate(page,'ADMIN');
    });

    test('dashboard navigation and localization',async({page})=>{
        await page.goto('/admin/dashboard');
        for (const path of ['products','products/new','orders','gallery']) {
            await expect(page.locator('main a[href="/admin/'+path+'"]')).toBeVisible();
        }
        await page.getByTestId('language-toggle-button').click();
        await expect(page.locator('main h1')).toContainText(/[\u0b80-\u0bff]/);
        await page.getByTestId('theme-toggle-button').click();
        await expect(page.locator('html')).toHaveClass(/dark/);
    });

    test('Manage Products pagination, filtering and search',async({page})=>{
        await page.goto('/admin/products');
        await page.getByRole('button',{name:'Next',exact:true}).click();
        await expect(page.getByText(/Page 2 of/)).toBeVisible({timeout:15000});
        await page.getByLabel('Filter by status').selectOption('ACTIVE');
        await expect(page.getByText(/Page 1 of/)).toBeVisible();
        await page.getByLabel(/Search by product/).fill(tag());
        await expect(page.getByText('No products found')).toBeVisible();
    });

    test('orders search, filtering and pagination', async({page},info)=>{
        const pages = await new AdminOrdersPage(page).verify(tag());
        if(pages<=1) info.annotations.push({type:'not-run',description:'Insufficient QA orders to navigate to page two'});
    });

    test('gallery list and category filter without edits',async({page})=>{
        await page.goto('/admin/gallery');
        await expect(page.getByRole('heading',{name:'Gallery Manager'})).toBeVisible();
        const farm=page.getByRole('button',{name:/^Farm/});
        await farm.click();
        await expect(farm).toHaveAttribute('aria-pressed','true');
        await expect(page.getByText('Failed to load gallery images.')).toHaveCount(0);
    });

    test('isolated draft product create, edit, persistence and owned cleanup',async({page})=>{
        test.setTimeout(120000);
        test.skip(process.env.QA_DRAFT_TESTS!=='ep-curly-rice-addaupec','QA development branch verification required');
        const preflight=await qaApi(page).get('/api/orders?search=QA-AUTO-preflight',{maxRedirects:0});
        expect(preflight.status()).toBe(200);
        const name=tag();
        const product=new AdminProductPage(page);
        const owned=new Set<string>();
        await page.context().route('**/api/products**',route=>{
            const req=route.request();
            const url=new URL(req.url());
            if(url.origin!==origin) return route.abort();
            if(req.method()==='GET') return route.fallback();
            const creating=req.method()==='POST' && url.pathname==='/api/products';
            const editing=req.method()==='PATCH' && owned.has(url.pathname);
            if(!creating && !editing) return route.abort();
            const data=req.postDataJSON();
            if(data.sku!==name || data.status!=='DRAFT' || data.primaryImage) return route.abort();
            return route.continue();
        });
        await page.goto('/admin/products/new');
        await product.fillProduct(name);
        await product.submit(false,false);
        const lookup='/api/products?status=DRAFT&search='+name;
        const find=async()=> (await (await qaApi(page).get(lookup,{maxRedirects:0})).json()).products;
        const [created]=await find();
        if(created.sku!==name || !/^[a-zA-Z0-9_-]+$/.test(created.id)) throw new Error('Cannot establish test record ownership');
        const path='/api/products/'+created.id;
        owned.add(path);
        const read=async()=>{
            const response=await qaApi(page).get(path,{maxRedirects:0});
            expect(response.status()).toBe(200);
            const row=(await response.json()).product;
            if(row.id!==created.id || row.sku!==name || row.status!=='DRAFT') throw new Error('Ownership mismatch');
            return row;
        };
        try {
            expect(created.slug).toBe(name.toLowerCase());
            await page.goto('/admin/products/'+created.id+'/edit');
            await expect(product.field('name')).toHaveValue(name);
            await expect(product.field('currentStock')).toHaveValue('17');
            await product.field('name').fill(name+' edited');
            await product.field('currentStock').fill('19');
            await product.field('metaTitle').fill(name+' SEO');
            await product.submit(true,false);
            const row=await read();
            expect(row).toMatchObject({slug:created.slug,name:name+' edited',metaTitle:name+' SEO',isFeatured:true,
                inventory:[{currentStock:19,availableStock:19,reservedStock:0,warehouse:name,lowStockAlert:2,reorderPoint:4}]});
            expect(Number(row.retailPrice)).toBe(15.75);
            expect(row.keywords).toEqual([name,'pepper']);
        } finally {
            await read();
            const removed=await qaApi(page).delete(path,{maxRedirects:0});
            expect(removed.ok(),'Cleanup failed for '+name).toBe(true);
            expect((await find()).length).toBe(0);
        }
    });
});
