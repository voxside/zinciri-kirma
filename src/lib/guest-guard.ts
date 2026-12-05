// Misafir kilidi: hesapsız kişi uygulamayı gezebilir ama veri değiştiremez. Depolar (app-store, settings-store) her
// kullanıcı işleminden önce allowAction() sorar. Kilidin kendisini account-gate.ts kurar; bu dosya bağımlılıksızdır ki
// depolar onu döngüsel içe aktarma olmadan kullanabilsin.

let locked: () => boolean = () => false;
let onBlocked: () => void = () => {};

export function installGuestGuard(isLocked: () => boolean, blocked: () => void) {
  locked = isLocked;
  onBlocked = blocked;
}

/** true: işlem yapılabilir. Misafirse kayıt penceresi açılır ve false döner. */
export function allowAction(): boolean {
  if (!locked()) return true;
  onBlocked();
  return false;
}

/** Yalnızca okuma: kilit açık mı (pencere açılmaz). */
export const isGuestLocked = () => locked();
