const { Telegraf, Markup } = require('telegraf');
const { getJson } = require('serpapi');
const { ApifyClient } = require('apify-client');
const { createClient } = require('@supabase/supabase-js');

// 🔑 შენი პერსონალური გასაღებები (შენახულია სამომავლოდ)
const TELEGRAM_BOT_TOKEN = '8994506363:AAFa-NkkM8TEzjSusmXcIlPZQ5Dvg8o3ARU'; 
const SERPAPI_API_KEY = 'აქ_ჩაწერე_შენი_SERPAPI_გასაღები'; // მხოლოდ ეს ჩასვი, როცა აიღებ
const APIFY_API_TOKEN = 'apify_api_2e3gI3QJLE5e3Nca29r2gixuh0vP8B2BTmmr';
const SUPABASE_URL = 'https://omvbrngztduapkocxxcb.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Llr6cHGVIhO7_BQfiFriFw_oyHYl_J9';

const bot = new Telegraf(TELEGRAM_BOT_TOKEN);
const apifyClient = new ApifyClient({ token: APIFY_API_TOKEN });
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ფუნქცია: რეალური ტრენდის წამოღება TikTok-იდან
async function fetchRealTikTokTrend() {
    try {
        const input = {
            "hashtags": ["tiktokmademebuyit"],
            "resultsPerPage": 2,
            "shouldDownloadVideos": false
        };
        const run = await apifyClient.actor("clockworks/tiktok-scraper").call(input);
        const { items } = await apifyClient.dataset(run.defaultDatasetId).listItems();
        
        if (items && items.length > 0) {
            return {
                title: items[0].text || "Viral Dropshipping Product",
                videoUrl: items[0].webVideoUrl || `https://www.tiktok.com/@video/${items[0].id}`,
                views: items[0].playCount || 0
            };
        }
        return null;
    } catch (error) {
        console.error("🔒 Apify Error:", error.message);
        return null;
    }
}

// ბოტის /start ბრძანება
bot.start(async (ctx) => {
    const userId = ctx.from.id;
    const username = ctx.from.username || '';

    const { data } = await supabase.from('users').select('*').eq('id', userId);
    if (!data || data.length === 0) {
        await supabase.from('users').insert([
            { id: userId, username: username, clicks: 0, is_premium: false }
        ]);
    }

    ctx.reply(
        `გამარჯობა! 👋 კეთილი იყოს შენი მობრძანება EcomSpy ასისტენტში.\n\nმიიღე წვდომა უახლეს ვირუსულ პროდუქტებზე მომენტალურად.`,
        Markup.keyboard([['🚀 ტრენდული პროდუქტები'], ['💳 პრემიუმ პაკეტი']]).resize()
    );
});

// ღილაკი: ტრენდული პროდუქტები
bot.hears('🚀 ტრენდული პროდუქტები', async (ctx) => {
    const userId = ctx.from.id;

    const { data, error } = await supabase.from('users').select('*').eq('id', userId).single();
    if (error || !data) return ctx.reply('❌ სისტემური შეცდომა. ჩაწერეთ /start');

    if (!data.is_premium && data.clicks >= 3) {
        return ctx.reply(
            '⚠️ <b>თქვენი უფასო დღიური ლიმიტი (3 ძებნა) ამოიწურა!</b>\n\n' +
            'ულიმიტო რეალურ დროში ძებნისთვის შეიძინეთ პრემიუმ ვერსია.',
            { 
                parse_mode: 'HTML', 
                ...Markup.inlineKeyboard([[Markup.button.callback('💳 Premium-ის ყიდვა ($9.99)', 'pay_stars')]]) 
            }
        );
    }

    await supabase.from('users').update({ clicks: data.clicks + 1 }).eq('id', userId);
    await ctx.reply('🔄 შევდივარ TikTok-ზე, მიმდინარეობს ვიდეოების ანალიზი...');

    const tiktokData = await fetchRealTikTokTrend();
    if (!tiktokData) return ctx.reply('❌ მონაცების წამოღება ვერ მოხერხდა.');

    const cleanSearchTitle = tiktokData.title.replace(/#\w+/g, '').trim() || "Viral Product";
    const searchKeywords = cleanSearchTitle.split(' ').slice(0, 4).join(' ');

    let aliExpressUrl = `https://www.aliexpress.com/wholesale?SearchText=${encodeURIComponent(searchKeywords)}`;
    try {
        const serpResponse = await getJson({ engine: "google", q: `${searchKeywords} site:aliexpress.com`, api_key: SERPAPI_API_KEY });
        if (serpResponse.organic_results?.[0]?.link) aliExpressUrl = serpResponse.organic_results[0].link;
    } catch (e) {}

    const formattedViews = tiktokData.views > 1000000 ? (tiktokData.views / 1000000).toFixed(1) + 'M' : (tiktokData.views / 1000).toFixed(1) + 'K';
    const displayTitle = tiktokData.title.length > 80 ? tiktokData.title.substring(0, 80) + '...' : tiktokData.title;

    await ctx.replyWithHTML(
        `🔥 <b>ნაპოვნია რეალური ტრენდი TikTok-ზე!</b> (ძებნა: ${data.is_premium ? 'ულიმიტო' : data.clicks + 1 + '/3'})\n\n` +
        `📝 <b>აღწერა:</b> ${displayTitle}\n` +
        `📈 <b>ნახვები:</b> ${formattedViews}\n\n` +
        `📱 <a href="${tiktokData.videoUrl}">ნახე ვიდეო TikTok-ზე</a>\n` +
        `🛍️ <a href="${aliExpressUrl}">პირდაპირი ლინკი AliExpress-ზე</a>`,
        Markup.inlineKeyboard([
            [Markup.button.url('📱 TikTok ვიდეო', tiktokData.videoUrl)],
            [Markup.button.url('🛍️ AliExpress მომწოდებელი', aliExpressUrl)]
        ])
    );
});

// ღილაკი: პრემიუმ პაკეტის ინფორმაცია
bot.hears('💳 პრემიუმ პაკეტი', (ctx) => {
    ctx.reply(
        '💎 <b>EcomSpy Premium</b>\n\n' +
        '• ულიმიტო ყოველდღიური ძებნა\n' +
        '• ექსკლუზიური წვდომა ტრენდებზე\n\n' +
        '💵 ღირებულება: ~ $9.99 (500 Telegram Stars)\n\n' +
        '<i>გასააქტიურებლად დააჭირეთ ქვედა ღილაკს:</i>',
        { parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback('🚀 ყიდვა (Telegram Stars)', 'pay_stars')]]) }
    );
});

// 💳 გადახდის ინვოისის გენერაცია
bot.action('pay_stars', async (ctx) => {
    try {
        await ctx.answerCbQuery();
        await ctx.replyWithInvoice({
            title: '👑 EcomSpy Premium წვდომა',
            description: 'ულიმიტო წვდომა TikTok Dropshipping ტრენდებზე 1 თვის განმავლობაში.',
            payload: 'premium_subscription',
            provider_token: '', 
            currency: 'XTR', 
            prices: [{ label: 'Premium 1 Month', amount: 500 }] 
        });
    } catch (e) {
        console.error("ინვოისის შეცდომა:", e.message);
        ctx.reply("❌ გადახდის სისტემის გაშვება ვერ მოხერხდა.");
    }
});

// 🔄 გადახდის წინა შემოწმება
bot.on('pre_checkout_query', (ctx) => {
    ctx.answerPreCheckoutQuery(true);
});

// 🎉 გადახდის წარმატებით დასრულება
bot.on('successful_payment', async (ctx) => {
    const userId = ctx.from.id;

    const { error } = await supabase
        .from('users')
        .update({ is_premium: true })
        .eq('id', userId);

    if (error) {
        console.error("ბაზის შეცდომა გადახდისას:", error.message);
        return ctx.reply('⚠️ გადახდა წარმატებულია, მაგრამ ბაზაში სტატუსის განახლებისას მოხდა შეცდომა.');
    }

    ctx.reply('🎉 გილოცავთ! თქვენ წარმატებით შეიძინეთ EcomSpy Premium! ✨\n\nთქვენი ლიმიტები მოიხსნა, ახლის ძებნა შეგიძლიათ ულიმიტოდ.');
});

// Render-ისთვის პორტის გახსნა, რომ პროექტი არ გაითიშოს
const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => res.send('EcomSpy Bot is Live! 🚀'));

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    bot.launch().then(() => console.log('🚀 ბოტი მუშაობს ჩაშენებული გადახდებითა და ბაზით!'));
});