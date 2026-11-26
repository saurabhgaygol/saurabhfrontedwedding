import { Pipe, PipeTransform } from '@angular/core';

/** 1536 -> "1.5 KB" */
@Pipe({ name: 'fileSize' })
export class FileSizePipe implements PipeTransform {
  transform(bytes: number | null | undefined, digits = 1): string {
    if (bytes == null || isNaN(bytes)) return '–';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let value = bytes / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i++;
    }
    return `${value.toFixed(value >= 100 ? 0 : digits)} ${units[i]}`;
  }
}

/** 125 -> "2:05" */
@Pipe({ name: 'duration' })
export class DurationPipe implements PipeTransform {
  transform(seconds: number | null | undefined): string {
    if (seconds == null || isNaN(seconds)) return '0:00';
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = (s % 60).toString().padStart(2, '0');
    return h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${sec}` : `${m}:${sec}`;
  }
}

/** ISO date -> "3 hours ago" */
@Pipe({ name: 'timeAgo' })
export class TimeAgoPipe implements PipeTransform {
  transform(value: string | Date | null | undefined): string {
    if (!value) return '–';
    const then = new Date(value).getTime();
    const diff = Math.round((Date.now() - then) / 1000);
    const future = diff < 0;
    const abs = Math.abs(diff);
    const parts: Array<[number, string]> = [
      [60, 'second'],
      [3600, 'minute'],
      [86400, 'hour'],
      [86400 * 30, 'day'],
      [86400 * 365, 'month'],
    ];
    let text: string;
    if (abs < 45) {
      text = 'just now';
      return text;
    }
    const divisors = [1, 60, 3600, 86400, 86400 * 30, 86400 * 365];
    const names = ['second', 'minute', 'hour', 'day', 'month', 'year'];
    let idx = 0;
    for (let i = 0; i < parts.length; i++) {
      if (abs < parts[i][0]) {
        idx = i;
        break;
      }
      idx = i + 1;
    }
    const n = Math.max(1, Math.round(abs / divisors[idx]));
    text = `${n} ${names[idx]}${n > 1 ? 's' : ''}`;
    return future ? `in ${text}` : `${text} ago`;
  }
}
