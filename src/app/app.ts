import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {RouterOutlet} from '@angular/router';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {MatIconModule} from '@angular/material/icon';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {CommonModule} from '@angular/common';

interface ScrapeResult {
  platform: string;
  price: string;
  link: string;
  affiliateLink: string;
  image: string;
}

interface ScrapeResponse {
  title: string;
  productImage: string;
  results: ScrapeResult[];
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, FormsModule, MatIconModule, MatProgressSpinnerModule, CommonModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private http = inject(HttpClient);
  
  productUrl = signal('');
  isLoading = signal(false);
  scrapeData = signal<ScrapeResponse | null>(null);
  error = signal<string | null>(null);
  
  // FAQ State
  activeFaq = signal<number | null>(null);

  faqs = [
    {
      question: 'How accurate is the price intelligence?',
      answer: 'Our elite engine fetches real-time data directly from the source platforms. While we strive for 100% accuracy, prices can fluctuate rapidly in the digital marketplace.'
    },
    {
      question: 'Which platforms are currently supported?',
      answer: 'Currently, we provide intelligence for Amazon.in, Flipkart.com, and Meesho.com. We are constantly expanding our elite network to include more premium retailers.'
    },
    {
      question: 'Is my search data secure?',
      answer: 'Absolutely. WorkMate Elite does not track your personal browsing history. We only analyze the specific product URLs you provide to secure the best intelligence.'
    }
  ];

  toggleFaq(index: number) {
    this.activeFaq.set(this.activeFaq() === index ? null : index);
  }

  async onSearch() {
    if (!this.productUrl()) return;

    this.isLoading.set(true);
    this.scrapeData.set(null);
    this.error.set(null);

    try {
      const response = await this.http.post<ScrapeResponse>('/api/scrape', { url: this.productUrl() }).toPromise();
      
      // Artificial delay to ensure the "Premium Analyzing" experience
      setTimeout(() => {
        if (response) {
          // Sort results to find the lowest price
          const sortedResults = [...response.results].sort((a, b) => {
            const priceA = parseFloat(a.price.replace(/[^0-9.]/g, '')) || Infinity;
            const priceB = parseFloat(b.price.replace(/[^0-9.]/g, '')) || Infinity;
            return priceA - priceB;
          });
          this.scrapeData.set({ ...response, results: sortedResults });
          
          // Scroll to results
          setTimeout(() => {
            document.getElementById('results-section')?.scrollIntoView({ behavior: 'smooth' });
          }, 100);
        }
        this.isLoading.set(false);
      }, 3000); 
      
    } catch (err: unknown) {
      const errorMessage = (err as { error?: { error?: string } })?.error?.error || (err instanceof Error ? err.message : 'An unexpected error occurred.');
      this.error.set(errorMessage);
      this.isLoading.set(false);
    }
  }

  getLowestPrice(results: ScrapeResult[]): string {
    if (!results || results.length === 0) return '';
    return results[0].price;
  }
}
