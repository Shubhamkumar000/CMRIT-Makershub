import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPES,
  CMRIT_EMAIL_DOMAIN,
  DEPARTMENTS,
  type AccountType,
} from "@makershub/shared";
import { Controller, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "./FormField";

// Every field any account type can have; which ones apply depends on `accountType`.
export type ProfileFormValues = {
  accountType: AccountType;
  name: string;
  email: string;
  phone: string;
  password?: string;
  usn?: string;
  department?: string;
  hodName?: string;
  institution?: string;
  place?: string;
  visitPurpose?: string;
};

type Props = {
  control: Control<ProfileFormValues>;
  register: UseFormRegister<ProfileFormValues>;
  errors: FieldErrors<ProfileFormValues>;
  accountType: AccountType;
  // The email field is shown read-only on profile forms (it is changed separately, with verification).
  emailReadOnly?: boolean;
};

const needsCollegeEmail = (type: AccountType) => type === "student" || type === "faculty";

export function ProfileFields({ control, register, errors, accountType, emailReadOnly = false }: Props) {
  return (
    <div className="space-y-4">
      <FormField id="name" label="Full name" error={errors.name?.message}>
        <Input id="name" autoComplete="name" placeholder="Your full name" {...register("name")} />
      </FormField>

      <FormField id="accountType" label="I am a" error={errors.accountType?.message}>
        <Controller
          control={control}
          name="accountType"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="accountType">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ACCOUNT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {ACCOUNT_TYPE_LABELS[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <FormField
        id="email"
        label="Email"
        error={errors.email?.message}
        hint={
          emailReadOnly
            ? "Change your email from the Email section."
            : needsCollegeEmail(accountType)
              ? `Use your @${CMRIT_EMAIL_DOMAIN} email address.`
              : undefined
        }
      >
        <Input
          id="email"
          type="email"
          autoComplete="email"
          readOnly={emailReadOnly}
          placeholder={needsCollegeEmail(accountType) ? `name@${CMRIT_EMAIL_DOMAIN}` : "you@example.com"}
          {...register("email")}
        />
      </FormField>

      <FormField id="phone" label="Phone number" error={errors.phone?.message}>
        <Input id="phone" type="tel" autoComplete="tel" placeholder="10-digit mobile number" {...register("phone")} />
      </FormField>

      {accountType === "student" && (
        <FormField id="usn" label="USN" error={errors.usn?.message}>
          <Input id="usn" placeholder="e.g. 1CR22CS001" {...register("usn")} />
        </FormField>
      )}

      {accountType === "faculty" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="department" label="Department" error={errors.department?.message}>
            <Controller
              control={control}
              name="department"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="department">
                    <SelectValue placeholder="Choose" />
                  </SelectTrigger>
                  <SelectContent>
                    {DEPARTMENTS.map((department) => (
                      <SelectItem key={department} value={department}>
                        {department}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
          <FormField id="hodName" label="HOD name" error={errors.hodName?.message}>
            <Input id="hodName" placeholder="Your HOD's name" {...register("hodName")} />
          </FormField>
        </div>
      )}

      {accountType === "visitor" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="institution" label="Institution" error={errors.institution?.message}>
              <Input id="institution" placeholder="College or organisation" {...register("institution")} />
            </FormField>
            <FormField id="place" label="Place" error={errors.place?.message}>
              <Input id="place" placeholder="City" {...register("place")} />
            </FormField>
          </div>
          <FormField id="visitPurpose" label="Purpose" error={errors.visitPurpose?.message}>
            <Input
              id="visitPurpose"
              placeholder="e.g. Hackathon, campus visit, workshop"
              {...register("visitPurpose")}
            />
          </FormField>
        </>
      )}
    </div>
  );
}

// Field values from a user, for profile forms.
type ProfileSource = Partial<Omit<ProfileFormValues, "accountType">> & { accountType?: string | null };

export const profileDefaults = (user: ProfileSource): ProfileFormValues => ({
  accountType: ACCOUNT_TYPES.includes(user.accountType as AccountType) ? (user.accountType as AccountType) : "student",
  name: user.name ?? "",
  email: user.email ?? "",
  phone: user.phone ?? "",
  usn: user.usn ?? "",
  department: user.department ?? undefined,
  hodName: user.hodName ?? "",
  institution: user.institution ?? "",
  place: user.place ?? "",
  visitPurpose: user.visitPurpose ?? "",
});
