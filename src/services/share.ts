import { Linking, Share } from 'react-native';

/** Opens WhatsApp with `text` ready to send; falls back to the system share sheet if it isn't installed. */
export async function shareOnWhatsApp(text: string): Promise<void> {
  try {
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(text)}`);
  } catch {
    await Share.share({ message: text });
  }
}

export const GROCERY_APPS = [
  { key: 'blinkit', label: 'Blinkit', searchUrl: (q: string) => `https://blinkit.com/s/?q=${encodeURIComponent(q)}` },
  { key: 'zepto', label: 'Zepto', searchUrl: (q: string) => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}` },
  { key: 'instamart', label: 'Instamart', searchUrl: (q: string) => `https://www.swiggy.com/instamart/search?custom_back=true&query=${encodeURIComponent(q)}` },
] as const;

/** Item names carry hints like "Fresh Sabzi (Palak, Lauki)"; grocery search works best on the plain words. */
export const groceryQuery = (name: string) => name.replace(/\(.*?\)/g, '').split('/')[0].trim();
