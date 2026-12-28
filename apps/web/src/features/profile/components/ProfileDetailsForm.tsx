import {
  isCmritEmail,
  requiresCmritEmail,
  updateProfileSchema,
  type AuthUser,
  type UpdateProfileInput,
} from "@makershub/shared";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { zodResolver } from "@/lib/form";
import { ApiError } from "@/lib/http";
import { profileAPI } from "@/features/auth/api";
import { ProfileFields, profileDefaults, type ProfileFormValues } from "@/features/auth/components/ProfileFields";
import { useAuth } from "@/features/auth/hooks/useAuth";

// Edits name, phone, account type and type-specific details. The email is changed separately.
export function ProfileDetailsForm({
  user,
  submitLabel,
  onSaved,
}: {
  user: AuthUser;
  submitLabel: string;
  onSaved?: () => void;
}) {
  const { setUser } = useAuth();
  const {
    control,
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver<ProfileFormValues>(updateProfileSchema),
    defaultValues: profileDefaults(user),
    shouldUnregister: true,
  });
  const accountType = watch("accountType");

  // Keep the read-only email in step with changes made in the Email section.
  useEffect(() => setValue("email", user.email), [user.email, setValue]);

  const needsEmailChange = requiresCmritEmail(accountType) && !isCmritEmail(user.email);

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      const { user: updated } = await profileAPI.update(values as UpdateProfileInput);
      setUser(updated);
      reset(profileDefaults(updated));
      toast({ title: "Profile saved" });
      onSaved?.();
    } catch (error) {
      if (error instanceof ApiError) {
        for (const field of error.fieldErrors) {
          if (field.path && field.msg) setError(field.path as keyof ProfileFormValues, { message: field.msg });
        }
      }
      toast({ title: error instanceof Error ? error.message : "Could not save", variant: "destructive" });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <ProfileFields control={control} register={register} errors={errors} accountType={accountType} emailReadOnly />
      {needsEmailChange && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Student and faculty accounts need a college email. Change your email to your @cmrit.ac.in address first.
        </p>
      )}
      <Button type="submit" disabled={isSubmitting || needsEmailChange || (!isDirty && user.profileComplete)}>
        {isSubmitting ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
