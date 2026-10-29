import { z } from 'zod';

/**
 * ISO 4217 alphabetic codes accepted for charging money (tariff, estimated cost).
 *
 * Source: ISO 4217 List One (current currency & funds), published 2026-09-17 by SIX Financial
 * Information AG as ISO 4217 Maintenance Agency
 * (https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml,
 * retrieved 2026-10-10). Every alphabetic code of that list, except:
 * - fund codes (`IsFund="true"`): BOV, CHE, CHW, CLF, COU, MXV, USN, UYI, UYW, XAD;
 * - precious metals: XAG, XAU, XPD, XPT;
 * - XTS (testing) and XXX (no currency);
 * - bond-market and supranational units of account, which are not means of payment:
 *   XBA, XBB, XBC, XBD, XDR, XSU, XUA.
 *
 * Maintained by hand: when ISO publishes an amendment, update this list and the date above.
 * Runtime ICU data (`Intl.supportedValuesOf`) is deliberately not used: it differs between
 * runtimes, so the same plan could validate differently on the server and in the browser.
 */
export const ISO_4217_CURRENCY_CODES = [
  'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BHD', 'BIF',
  'BMD', 'BND', 'BOB', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY',
  'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD',
  'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR',
  'ILS', 'INR', 'IQD', 'IRR', 'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW',
  'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK',
  'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR',
  'NZD', 'OMR', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RUB', 'RWF',
  'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SVC', 'SYP',
  'SZL', 'THB', 'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD', 'UYU',
  'UZS', 'VED', 'VES', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XCG', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW',
  'ZWG',
] as const;
export type CurrencyCode = (typeof ISO_4217_CURRENCY_CODES)[number];

/** A money currency. Every money value carries one; no currency is ever assumed. */
export const currencyCodeSchema = z.enum(ISO_4217_CURRENCY_CODES, {
  errorMap: () => ({ message: 'expected an ISO 4217 currency code for a means of payment' }),
});
