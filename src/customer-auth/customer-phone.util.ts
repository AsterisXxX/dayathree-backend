import { BadRequestException } from '@nestjs/common';

export function normalizeCustomerEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeCustomerPhone(phone: string): string {
  const trimmed = phone.trim();
  const compact = trimmed.replace(/[\s()-]/g, '');
  let digits = compact.startsWith('+') ? compact.slice(1) : compact;

  if (!/^\d+$/.test(digits)) {
    throw new BadRequestException('Invalid phone number');
  }

  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  }

  if (!digits.startsWith('62') || digits.length < 10 || digits.length > 16) {
    throw new BadRequestException('Invalid phone number');
  }

  return digits;
}
