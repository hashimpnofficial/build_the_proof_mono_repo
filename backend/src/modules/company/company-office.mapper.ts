import type { CompanyOffice } from '@prisma/client';

export interface OfficeDto {
  id: string;
  label: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  country: string;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toOfficeDto(office: CompanyOffice): OfficeDto {
  return {
    id: office.id,
    label: office.label,
    addressLine1: office.addressLine1,
    addressLine2: office.addressLine2,
    city: office.city,
    region: office.region,
    postalCode: office.postalCode,
    country: office.country,
    isPrimary: office.isPrimary,
    createdAt: office.createdAt,
    updatedAt: office.updatedAt,
  };
}
