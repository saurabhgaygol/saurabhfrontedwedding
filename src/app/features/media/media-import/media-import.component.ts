import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { MediaService } from '../../../core/services/media.service';
import { EventService } from '../../../core/services/event.service';
import { SettingsService } from '../../../core/services/settings.service';
import { ToastService } from '../../../core/services/toast.service';
import { UPLOAD_ACCEPT, UploadQueueService } from '../../../core/services/upload-queue.service';
import { WeddingService } from '../../../core/services/wedding.service';
import { FileSizePipe } from '../../../shared/pipes/format.pipes';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';

interface ScanResult {
    /** Photos and videos found in the folder. */
    found: number;
    /** Already on the server for this wedding: skipped. */
    existing: File[];
    /** Not on the server yet: these are uploaded. */
    fresh: File[];
    /** Same name and size twice inside the picked folder. */
    repeated: number;
    /** Not photo/video (Thumbs.db, .txt, ...). */
    ignored: number;
}

const SYSTEM_FILES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);
const MEDIA_EXT = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'mp4', 'mov', 'webm', 'mkv'];

/**
 * Admin: bring photos/videos from the laptop into a wedding.
 * Pick a folder (or drop it), the page first compares it with what the server already has
 * (file name + size) and uploads ONLY the files that are not there yet.
 * Uses its own upload queue instance, so it never mixes with the guest upload page.
 */
@Component({
    selector: 'app-media-import',
    imports: [ModalComponent, IconComponent, FileSizePipe],
    providers: [UploadQueueService],
    templateUrl: './media-import.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaImportComponent {
    private readonly media = inject(MediaService);
    private readonly weddings = inject(WeddingService);
    private readonly events = inject(EventService);
    private readonly settings = inject(SettingsService);
    private readonly toast = inject(ToastService);
    readonly queue = inject(UploadQueueService);

    readonly open = input(false);
    /** Wedding to preselect (the wedding page, or the library's wedding filter). */
    readonly weddingId = input<number | null>(null);
    readonly closed = output<void>();

    readonly accept = UPLOAD_ACCEPT + ',.heic,.heif';
    readonly weddingOptions = this.weddings.summaries;

    private readonly chosenWedding = signal<number | null | undefined>(undefined);
    readonly selectedWedding = computed(() => {
        const own = this.chosenWedding();
        return own === undefined ? this.weddingId() : own;
    });
    readonly eventId = signal<number | null>(null);
    readonly eventOptions = computed(() => {
        const w = this.selectedWedding();
        return w === null ? [] : this.events.forWedding(w);
    });

    readonly picked = signal<File[]>([]);
    readonly folderName = signal('');
    readonly dragging = signal(false);
    readonly scanning = signal(false);

    private readonly existingKeys = computed(() => {
        const w = this.selectedWedding();
        const set = new Set<string>();
        if (w === null) return set;
        for (const m of this.media.all()) if (m.weddingId === w) set.add(this.key(m.fileName, m.sizeBytes));
        return set;
    });

    readonly scan = computed<ScanResult | null>(() => {
        const files = this.picked();
        if (!files.length) return null;
        const have = this.existingKeys();
        const seen = new Set<string>();
        const r: ScanResult = { found: 0, existing: [], fresh: [], repeated: 0, ignored: 0 };
        for (const f of files) {
            if (!this.isMedia(f)) {
                r.ignored++;
                continue;
            }
            r.found++;
            const k = this.key(f.name, f.size);
            if (have.has(k)) r.existing.push(f);
            else if (seen.has(k)) r.repeated++;
            else {
                seen.add(k);
                r.fresh.push(f);
            }
        }
        return r;
    });

    readonly freshPreview = computed(() => (this.scan()?.fresh ?? []).slice(0, 40));
    readonly freshBytes = computed(() => (this.scan()?.fresh ?? []).reduce((s, f) => s + f.size, 0));

    // ---- upload progress (from this component's own queue) ----
    readonly total = computed(() => this.queue.items().length);
    readonly started = computed(() => this.total() > 0);
    readonly doneCount = computed(() => this.queue.completedCount());
    readonly failed = computed(() => this.queue.items().filter((i) => i.status === 'FAILED'));
    readonly refused = computed(() => this.queue.items().filter((i) => i.status === 'REJECTED'));
    readonly finished = computed(
        () => this.started() && this.queue.activeCount() === 0 && this.failed().length === 0,
    );

    chooseWedding(event: Event): void {
        const v = (event.target as HTMLSelectElement).value;
        this.chosenWedding.set(v === '' ? null : Number(v));
        this.eventId.set(null);
    }

    chooseEvent(event: Event): void {
        const v = (event.target as HTMLSelectElement).value;
        this.eventId.set(v === '' ? null : Number(v));
    }

    onFolderPicked(event: Event): void {
        const input = event.target as HTMLInputElement;
        const files = Array.from(input.files ?? []);
        input.value = '';
        const rel = (files[0] as File & { webkitRelativePath?: string } | undefined)?.webkitRelativePath ?? '';
        this.folderName.set(rel.includes('/') ? rel.split('/')[0] : '');
        this.picked.set(files);
    }

    onFilesPicked(event: Event): void {
        const input = event.target as HTMLInputElement;
        const files = Array.from(input.files ?? []);
        input.value = '';
        this.folderName.set('');
        this.picked.set(files);
    }

    onDragOver(event: DragEvent): void {
        event.preventDefault();
        this.dragging.set(true);
    }

    async onDrop(event: DragEvent): Promise<void> {
        event.preventDefault();
        this.dragging.set(false);
        const items = Array.from(event.dataTransfer?.items ?? []);
        const entries = items.map((i) => i.webkitGetAsEntry?.() ?? null).filter((e): e is FileSystemEntry => !!e);
        if (!entries.length) return;
        this.scanning.set(true);
        try {
            const files: File[] = [];
            for (const e of entries) await this.walk(e, files);
            this.folderName.set(entries.length === 1 && entries[0].isDirectory ? entries[0].name : '');
            this.picked.set(files);
        } catch {
            this.toast.error('Could not read that folder. Try the "Choose folder" button.');
        } finally {
            this.scanning.set(false);
        }
    }

    clearPicked(): void {
        this.picked.set([]);
        this.folderName.set('');
    }

    startUpload(): void {
        const wedding = this.selectedWedding();
        const r = this.scan();
        if (wedding === null || !r || !r.fresh.length) return;
        this.queue.configure({ weddingId: wedding, guestId: null, requireModeration: false, allowVideo: true });
        const res = this.queue.add(r.fresh, this.eventId());
        if (res.rejected.length) {
            this.toast.info(`${res.rejected.length} file(s) not added (too large or unsupported).`);
        }
        this.picked.set([]);   // the rest of the list now lives in the queue; the scan must not shrink while uploading
    }

    retryFailed(): void {
        this.failed().forEach((i) => this.queue.retry(i.key));
    }

    startAnother(): void {
        this.queue.reset();
        this.clearPicked();
    }

    close(): void {
        this.closed.emit();
    }

    private key(name: string, size: number): string {
        return `${name.trim().toLowerCase()}|${size}`;
    }

    private isMedia(file: File): boolean {
        const name = file.name.toLowerCase();
        if (name.startsWith('.') || SYSTEM_FILES.has(name)) return false;
        const mime = file.type.toLowerCase();
        if (this.settings.allowedPhotoTypes().includes(mime) || this.settings.allowedVideoTypes().includes(mime)) return true;
        const ext = name.split('.').pop() ?? '';
        return !mime && MEDIA_EXT.includes(ext);
    }

    private async walk(entry: FileSystemEntry, out: File[]): Promise<void> {
        if (entry.isFile) {
            out.push(await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej)));
        } else if (entry.isDirectory) {
            const reader = (entry as FileSystemDirectoryEntry).createReader();
            for (; ;) {
                const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
                if (!batch.length) break;
                for (const child of batch) await this.walk(child, out);
            }
        }
    }
}