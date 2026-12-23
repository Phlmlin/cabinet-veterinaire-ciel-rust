import logoFallback from '@/assets/logo-ciel.png';
import { useClinic } from '@/lib/clinic';
import { cn } from '@/lib/utils';

export function BrandLogo({ className, size = 40 }: { className?: string; size?: number }) {
    const clinic = useClinic();
    const src = clinic.clinic_logo_url || logoFallback;
    return (
        <img
            src={src}
            alt={clinic.clinic_name}
            width={size}
            height={size}
            style={{ width: size, height: size }}
            className={cn('rounded-full object-contain', className)}
        />
    );
}
