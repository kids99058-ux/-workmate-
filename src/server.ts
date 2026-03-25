import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';
import axios from 'axios';
import {load} from 'cheerio';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json());

/**
 * Basic Web Scraper Endpoint
 */
app.post('/api/scrape', async (req, res) => {
  const { url } = req.body;

  if (!url) {
    res.status(400).json({ error: 'URL is required' });
    return;
  }

  try {
    const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
    
    // Fetch the initial page to get the product title
    const response = await axios.get(url, {
      headers: { 'User-Agent': userAgent }
    });
    const $ = load(response.data);
    
    let title = '';
    let amazonPrice = 'N/A';
    let productImage = '';

    if (url.includes('amazon')) {
      title = $('#productTitle').text().trim();
      amazonPrice = $('.a-price-whole').first().text().trim() || $('#priceblock_ourprice').text().trim() || $('#priceblock_dealprice').text().trim() || 'N/A';
      productImage = $('#landingImage').attr('src') || '';
    } else if (url.includes('flipkart')) {
      title = $('.B_NuCI').text().trim();
      amazonPrice = $('._30jeq3._16Jk6d').first().text().trim() || 'N/A';
      productImage = $('img._396cs4').attr('src') || '';
    } else if (url.includes('meesho')) {
      title = $('span[class*="ProductTitle"]').text().trim();
      amazonPrice = $('h4[class*="PriceText"]').first().text().trim() || 'N/A';
      productImage = $('img[class*="ProductImage"]').attr('src') || '';
    }

    if (!title) {
      title = $('title').text().trim();
    }

    // Parallel search on other platforms
    const searchTasks = [
      (async () => {
        if (url.includes('amazon')) return { platform: 'Amazon', price: amazonPrice, link: url, image: productImage };
        try {
          const searchUrl = `https://www.amazon.in/s?k=${encodeURIComponent(title)}`;
          const res = await axios.get(searchUrl, { headers: { 'User-Agent': userAgent }, timeout: 5000 });
          const $s = load(res.data);
          const price = $s('.a-price-whole').first().text().trim() || 'N/A';
          const image = $s('img.s-image').first().attr('src') || '';
          return { platform: 'Amazon', price: price !== 'N/A' ? '₹' + price : 'N/A', link: searchUrl, image };
        } catch {
          return { platform: 'Amazon', price: 'N/A', link: `https://www.amazon.in/s?k=${encodeURIComponent(title)}`, image: '' };
        }
      })(),
      (async () => {
        if (url.includes('flipkart')) return { platform: 'Flipkart', price: amazonPrice, link: url, image: productImage };
        try {
          const searchUrl = `https://www.flipkart.com/search?q=${encodeURIComponent(title)}`;
          const res = await axios.get(searchUrl, { headers: { 'User-Agent': userAgent }, timeout: 5000 });
          const $s = load(res.data);
          const price = $s('._30jeq3').first().text().trim() || 'N/A';
          const image = $s('img._396cs4').first().attr('src') || '';
          return { platform: 'Flipkart', price, link: searchUrl, image };
        } catch {
          return { platform: 'Flipkart', price: 'N/A', link: `https://www.flipkart.com/search?q=${encodeURIComponent(title)}`, image: '' };
        }
      })(),
      (async () => {
        if (url.includes('meesho')) return { platform: 'Meesho', price: amazonPrice, link: url, image: productImage };
        try {
          const searchUrl = `https://www.meesho.com/search?q=${encodeURIComponent(title)}`;
          const res = await axios.get(searchUrl, { headers: { 'User-Agent': userAgent }, timeout: 5000 });
          const $s = load(res.data);
          const price = $s('h4[class*="PriceText"]').first().text().trim() || 'N/A';
          const image = $s('img[class*="ProductImage"]').first().attr('src') || '';
          return { platform: 'Meesho', price, link: searchUrl, image };
        } catch {
          return { platform: 'Meesho', price: 'N/A', link: `https://www.meesho.com/search?q=${encodeURIComponent(title)}`, image: '' };
        }
      })()
    ];

    const searchResults = await Promise.all(searchTasks);

    const results = searchResults.map(res => ({
      ...res,
      affiliateLink: res.link + (res.link.includes('?') ? '&' : '?') + (res.platform === 'Amazon' ? 'tag=workmate01-21' : 'affid=workmate01-21')
    }));

    res.json({ title, productImage, results });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Scraping error:', errorMessage);
    res.status(500).json({ error: 'Failed to scrape the product. Please try again later.' });
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
