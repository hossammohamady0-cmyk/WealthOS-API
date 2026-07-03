const express = require('express');
const cors = require('cors');
const puppeteer = require('puppeteer');

const app = express();
app.use(cors());

let goldCache = null;
let lastGoldFetch = 0;

const fetchGoldPrices = async () => {
    try {
        const browser = await puppeteer.launch({
            args: ['--no-sandbox', '--disable-setuid-sandbox'],
            headless: 'new'
        });
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        
        await page.goto('https://www.gold-price-today.com/egypt/', { waitUntil: 'domcontentloaded', timeout: 30000 });
        
        const prices = await page.evaluate(() => {
            const result = {};
            const rows = document.querySelectorAll('tr');
            rows.forEach(row => {
                const cols = row.querySelectorAll('td');
                if (cols.length >= 2) {
                    const type = cols[0].textContent.trim();
                    const priceText = cols[1].textContent.replace(/[^\d.]/g, '');
                    const priceNum = parseFloat(priceText);
                    if (!isNaN(priceNum)) {
                        if (type.includes('24')) result['24k'] = priceNum;
                        else if (type.includes('22')) result['22k'] = priceNum;
                        else if (type.includes('21')) result['21k'] = priceNum;
                        else if (type.includes('18')) result['18k'] = priceNum;
                        else if (type.includes('14')) result['14k'] = priceNum;
                        else if (type.includes('جنيه')) result['coin'] = priceNum;
                    }
                }
            });
            return result;
        });
        
        await browser.close();
        if (prices['21k']) {
            goldCache = prices;
            lastGoldFetch = Date.now();
        }
        return prices;
    } catch (e) {
        console.error('Scraping error:', e);
        return null;
    }
};

app.get('/api/gold', async (req, res) => {
    // Cache for 15 minutes to avoid being blocked
    if (goldCache && (Date.now() - lastGoldFetch < 15 * 60 * 1000)) {
        return res.json({ success: true, data: goldCache, cached: true });
    }
    
    const prices = await fetchGoldPrices();
    if (prices && prices['21k']) {
        res.json({ success: true, data: prices, cached: false });
    } else {
        if (goldCache) {
            res.json({ success: true, data: goldCache, cached: true, error: 'Failed to update, using old cache' });
        } else {
            res.status(500).json({ success: false, error: 'Failed to fetch gold prices' });
        }
    }
});

app.get('/', (req, res) => {
    res.send('WealthOS Scraper API is running.');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});
