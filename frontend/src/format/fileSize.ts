const sizeFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const KiB = 1024;
const MiB = KiB * KiB;

export function fileSize(size: number) {
    return size >= MiB
        ? sizeFormat.format(size / MiB) + ' МБ'
        : sizeFormat.format(size / KiB) + ' КБ';
}
