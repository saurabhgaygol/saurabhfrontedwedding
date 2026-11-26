import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MediaItem } from '../../../core/models/models';
import { DurationPipe } from '../../pipes/format.pipes';
import { tileBackground } from '../../util/visuals';
import { IconComponent } from '../icon/icon.component';

/**
 * Thumbnail tile. Shows the real thumbnail when one exists (`thumbnailUrl`),
 * otherwise a generated placeholder. Never loads original files.
 */
@Component({
  selector: 'app-media-tile',
  imports: [IconComponent, DurationPipe],
  templateUrl: './media-tile.component.html',
  styleUrl: './media-tile.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaTileComponent {
  readonly media = input.required<MediaItem>();
  /** CSS aspect-ratio value, e.g. "1 / 1". */
  readonly aspect = input('1 / 1');
  readonly selected = input(false);
  readonly selectable = input(false);
  readonly showStatus = input(false);

  readonly background = computed(() => tileBackground(this.media().seed));
}
