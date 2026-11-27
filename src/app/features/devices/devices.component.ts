import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Device } from '../../core/models/models';
import { ConfirmService } from '../../core/services/confirm.service';
import { DeviceService } from '../../core/services/device.service';
import { ToastService } from '../../core/services/toast.service';
import { TimeAgoPipe } from '../../shared/pipes/format.pipes';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { StatCardComponent } from '../../shared/ui/stat-card/stat-card.component';

@Component({
    selector: 'app-devices',
    imports: [PageHeaderComponent, StatCardComponent, IconComponent, EmptyStateComponent, TimeAgoPipe],
    templateUrl: './devices.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DevicesComponent {
    private readonly service = inject(DeviceService);
    private readonly confirm = inject(ConfirmService);
    private readonly toast = inject(ToastService);

    readonly devices = this.service.devices;
    readonly onlineCount = this.service.onlineCount;
    readonly queueTotal = this.service.queueTotal;
    readonly uploadedTodayTotal = this.service.uploadedTodayTotal;

    isOnline(d: Device): boolean {
        return this.service.isOnline(d);
    }

    async toggle(d: Device): Promise<void> {
        if (!d.disabled) {
            const ok = await this.confirm.ask({
                title: `Disable "${d.name}"?`,
                message: d.queueCount
                    ? `${d.queueCount} photos are still waiting on this device. They stay on the device and upload when you enable it again.`
                    : 'This device will stop uploading until you enable it again.',
                confirmLabel: 'Disable device',
                danger: true,
            });
            if (!ok) return;
        }
        this.service.setDisabled(d.id, !d.disabled).subscribe({
            next: () => this.toast.success(d.disabled ? 'Device enabled.' : 'Device disabled.'),
            error: () => this.toast.error('Could not update the device.'),
        });
    }
}