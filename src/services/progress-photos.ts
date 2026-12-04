import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

/**
 * Progress photos live only in the app's private documents folder: never uploaded, never in
 * the phone's gallery. The store keeps just the file name, because the folder's full path can
 * change when iOS updates the app.
 */

const dir = () => new Directory(Paths.document, 'progress-photos');

export const progressPhotoUri = (fileName: string) => new File(dir(), fileName).uri;

/** Lets the user take or choose a photo and keeps a copy for `date`. Null if they cancelled. */
export async function addProgressPhoto(date: string, source: 'camera' | 'library'): Promise<string | null> {
  const permission =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error(source === 'camera' ? 'FitBuddy needs camera access to take a photo.' : 'FitBuddy needs photo access to choose a photo.');
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false, exif: false };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (res.canceled) return null;
  const uri = res.assets[0]?.uri;
  if (!uri) return null;
  const folder = dir();
  if (!folder.exists) folder.create({ intermediates: true });
  const fileName = `${date}-${Date.now()}.jpg`;
  // Copy (not move): a gallery pick points at the user's own photo, which must stay where it is.
  await new File(uri).copy(new File(folder, fileName));
  return fileName;
}

export async function deleteProgressPhoto(fileName: string): Promise<void> {
  const file = new File(dir(), fileName);
  if (file.exists) file.delete();
}

/** Removes every progress photo, e.g. when starting over or deleting the account. */
export async function deleteAllProgressPhotos(): Promise<void> {
  const folder = dir();
  if (folder.exists) folder.delete();
}
