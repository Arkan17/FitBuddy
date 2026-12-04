import { DocumentDirectoryPath, exists, mkdir, moveFile, readDir, unlink } from '@dr.pogodin/react-native-fs';
import { launchCamera, launchImageLibrary, type ImagePickerResponse } from 'react-native-image-picker';

/**
 * Progress photos live only in the app's private documents folder: never uploaded, never in
 * the phone's gallery. The store keeps just the file name, because the folder's full path can
 * change when iOS updates the app.
 */

const DIR = `${DocumentDirectoryPath}/progress-photos`;

export const progressPhotoUri = (fileName: string) => `file://${DIR}/${fileName}`;

/** Lets the user take or choose a photo and keeps a copy for `date`. Null if they cancelled. */
export async function addProgressPhoto(date: string, source: 'camera' | 'library'): Promise<string | null> {
  const options = { mediaType: 'photo', maxWidth: 1080, maxHeight: 1440, quality: 0.7, saveToPhotos: false } as const;
  const res: ImagePickerResponse = source === 'camera' ? await launchCamera(options) : await launchImageLibrary({ ...options, selectionLimit: 1 });
  if (res.didCancel) return null;
  if (res.errorCode) throw new Error(res.errorMessage ?? res.errorCode);
  const uri = res.assets?.[0]?.uri;
  if (!uri) return null;
  if (!(await exists(DIR))) await mkdir(DIR);
  const fileName = `${date}-${Date.now()}.jpg`;
  await moveFile(uri.replace(/^file:\/\//, ''), `${DIR}/${fileName}`);
  return fileName;
}

export async function deleteProgressPhoto(fileName: string): Promise<void> {
  const path = `${DIR}/${fileName}`;
  if (await exists(path)) await unlink(path);
}

/** Removes every progress photo, e.g. when starting over or deleting the account. */
export async function deleteAllProgressPhotos(): Promise<void> {
  if (!(await exists(DIR))) return;
  for (const f of await readDir(DIR)) await unlink(f.path);
}
