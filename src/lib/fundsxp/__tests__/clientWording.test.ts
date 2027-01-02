import { describe, it, expect } from 'vitest';
import { applyClientWording } from '../client/clientWording';

describe('applyClientWording', () => {
  it('removes "~" before amounts and percentages only', () => {
    expect(applyClientWording('raise ~$75.00M, about ~36% of NAV')).toBe('raise $75.00M, about 36% of NAV');
    expect(applyClientWording('path ~/home stays')).toBe('path ~/home stays');
  });

  it('names the price after "basket average", keeping title case', () => {
    expect(applyClientWording('would lower the basket average.')).toBe('would lower the basket average price.');
    expect(applyClientWording('Funds That Would Lower the Basket Average')).toBe('Funds That Would Lower the Basket Average Price');
    expect(applyClientWording('lifts the basket average price to 90%')).toBe('lifts the basket average price to 90%');
  });

  it('uses "Funds to sell" for the basket list', () => {
    expect(applyClientWording('Funds sold:\nFund 4')).toBe('Funds to sell:\nFund 4');
  });

  it('replaces "yield" as a noun but not as a verb', () => {
    expect(applyClientWording('preserves top-tier forward yield')).toBe('preserves top-tier distributions');
    expect(applyClientWording('Funds Retained for Forward Yield')).toBe('Funds Retained for Distributions');
    expect(applyClientWording('the sale would yield $150M')).toBe('the sale would yield $150M');
  });
});
