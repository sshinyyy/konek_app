import { z } from "zod";

export const residentIdentityAddressSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  middleName: z.string().trim().max(80),
  lastName: z.string().trim().min(1).max(80),
  suffix: z.string().trim().max(20),
  houseNumber: z.string().trim().max(80).default(""),
  street: z.string().trim().max(120).default(""),
  purokSitio: z.string().trim().min(2).max(100),
  barangay: z.string().trim().min(2).max(100),
  cityMunicipality: z.string().trim().min(2).max(100),
  province: z.string().trim().max(100).default(""),
  postalCode: z.string().trim().regex(/^(?:\d{4})?$/).default(""),
});

export const residentProfileSchema = residentIdentityAddressSchema.extend({
  dateOfBirth: z.iso.date(),
  phone: z.string().trim().regex(/^\d{11}$/),
  civilStatus: z.enum(["Single", "Married", "Widowed", "Separated"]),
  gender: z.enum(["Male", "Female"]),
});

export function formatResidentName(value: Pick<z.infer<typeof residentIdentityAddressSchema>, "firstName" | "middleName" | "lastName" | "suffix">) {
  const name = [value.firstName, value.middleName, value.lastName].filter(Boolean).join(" ");
  return value.suffix ? `${name}, ${value.suffix}` : name;
}

export function formatResidentAddress(value: z.infer<typeof residentIdentityAddressSchema>) {
  return [
    value.houseNumber,
    value.street,
    value.purokSitio,
    value.barangay ? `Barangay ${value.barangay}` : "",
    value.cityMunicipality,
    [value.province, value.postalCode].filter(Boolean).join(" "),
  ].filter(Boolean).join(", ");
}
