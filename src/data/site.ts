import rawGalleryImages from './gallery.json';
import rawEvents from './events.json';

export interface GalleryImage {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface EventItem {
  title: string;
  date: string;
  location?: string;
  description?: string;
  url?: string;
}

// 正式網址（無 www）；canonical 與分享標籤都以它為準
export const siteUrl = 'https://galilee.org.tw';

export const adminUrl = 'https://admin-cloud-six.vercel.app/';

export const navItems = [
  { label: '首頁', href: '/' },
  { label: '禱告信', href: '/prayletter/' },
  { label: '照片區', href: '/pictures/' },
  { label: '報名區', href: '/join/' },
];

export const contact = {
  name: '財團法人基督教加利利傳道會',
  taxId: '66928521',
  address: '新北市新店區北新路一段 89 號 10 樓之 3',
  phone: '02-29137225',
  fax: '02-86658221',
  website: siteUrl,
  postalName: '基督教加利利傳道會',
  postalAccount: '1514 6314',
  bank: '合作金庫（銀行代碼006）',
  bankName: '財團法人新北市基督教加利利傳道會',
  bankAccount: '0080-717 402 620',
  coworkerPhones: [
    { name: '廖石開', phone: '0928-145927' },
    { name: '高振航', phone: '0928-061745' },
  ],
};

export const galleryImages: GalleryImage[] = rawGalleryImages;
export const events: EventItem[] = rawEvents;
