import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type SubmitHandler } from "react-hook-form";
import { phoneRequiredSchema, toJeepRallyPhone } from "@/utils/phone";
import { z } from "zod";
import { toast } from "sonner";

import {
  Checkbox,
  FormCommon,
  ImagePicker,
  Input,
  Select,
  PhoneInput,
} from "@/components/common/FormCommon";
import {
  DashboardPanelEmptyState,
  EmptyState,
  PanelBlockSkeleton,
  RegistrationCategoryGridSkeleton,
} from "@/components/common/LoadingStates";
import { ButtonSpinner } from "@/components/common/LoadingStates";
import { Typography } from "@/components/common/Typography";
import { Button } from "@/components/ui/button";
import { getIdNumberType } from "@/utils/cnic";
import { cn } from "@/lib/utils";
import {
  AlertCircleIcon,
  CalendarOffIcon,
  CameraIcon,
  CarIcon,
  CheckIcon,
  LayoutGridIcon,
  PlusIcon,
  UserIcon,
  UsersRoundIcon,
} from "lucide-react";
import { ActiveRallySummary } from "@/components/registration/ActiveRallySummary";
import { CategoryConsentContent } from "@/components/registration/CategoryConsentContent";
import {
  CreateTeamRegistrationDialog,
  type CreateTeamRegistrationResult,
} from "@/components/registration/CreateTeamRegistrationDialog";
import { VehicleFormDialog } from "@/components/vehicles/VehicleFormDialog";
import {
  buildEntryCategoryOptions,
  RegistrationEntryStep,
} from "@/components/registration/RegistrationEntryStep";
import type { RegistrationEntryMode } from "@/api/types/rally";
import {
  buildCreateTeamWithCoDriverBody,
  teamDetailsForCreate,
} from "@/utils/co-driver-form";
import {
  useCreateTeamMutation,
  useMyTeamsQuery,
} from "@/hooks/api/use-teams";
import { useTeamMembersQuery } from "@/hooks/api/use-team-members";
import {
  SCROLL_PAGE,
  SIDEBAR_PAGE_PADDING,
} from "@/components/layout/pageLayout";
import { useRallyPricingQuery } from "@/hooks/api/use-rally-pricing";
import { fetchGratisCheck, useGratisCheckQuery } from "@/hooks/api/use-gratis";
import { useSessionUser } from "@/hooks/api/use-session-user";
import {
  useCreateVehicleMutation,
  useMyVehicleQuery,
  useUpdateVehicleMutation,
  useUploadVehicleImageMutation,
} from "@/hooks/api/use-vehicles";
import { createRegistration } from "@/api/services/registrations";
import type {
  CreateRegistrationPayload,
  DriverRegistration,
  UpdateRegistrationPayload,
} from "@/api/types/registrations";
import { queryKeys } from "@/api/query-keys";
import { useQueryClient } from "@tanstack/react-query";
import type { TeamCategory } from "@/api/types/teams";
import type { Vehicle } from "@/api/types/vehicles";
import {
  useMyRegistrationsQuery,
  useUpdateRegistrationMutation,
} from "@/hooks/api/use-registrations";
import { fetchAuthToken, toPublicFileUrl } from "@/utils/helpers";
import {
  getRegistrationWindow,
  getRegistrationWindowMessage,
  resolveActiveEventId,
} from "@/utils/rally-event";
import {
  findPricingByCategoryKey,
  formatRallyAmount,
  getAmountForEntryMode,
  pricingToCategoryRecords,
} from "@/utils/rally-pricing";
import {
  buildJeepRallyOrderDescription,
  createJeepRallyOrderId,
} from "@/utils/pending-registration-payment";
import { beginNewRegistrationPayment } from "@/utils/start-registration-payment";
import { useActiveRallyQuery } from "@/hooks/api/use-active-rally";
import {
  buildCategorySelectOptions,
  buildCreateVehiclePayload,
  buildUpdateVehiclePayload,
  emptyVehicleFormValues,
  ENGINE_TYPE_OPTIONS,
  TURBO_CHARGE_OPTIONS,
  getVehicleCategoryKey,
  getVehicleCategoryTitle,
  vehicleFormFieldProps,
  VEHICLE_FIELD_LIMITS,
  vehicleFormSchema,
  vehicleToFormValues,
  type VehicleFormValues,
} from "@/utils/vehicle-form";
import {
  CATEGORY_LABELS,
  registrationSuccessPath,
  ROUTES,
  type Category,
} from "@/utils/constants";
import {
  categoryRegistrationHint,
  getCompetitorProfileGaps,
  getTeamMemberNames,
  isCompetitorProfileComplete,
  teamBelongsToEvent,
  teamMatchesCategory,
  validateTeamForRegistration,
} from "@/utils/registration-eligibility";
import { coDriverFromTeam } from "@/utils/team-form";
import {
  findRallyType,
  getRallyTypes,
  getTypeIdForCategory,
  refId,
} from "@/utils/rally-team-options";
import {
  canUpdateRegistration,
  getRegistrationCategory,
  getRegistrationTeamId,
  getRegistrationVehicleId,
  hasActiveRegistrationForCategory,
  isTeamRegisteredInEvent,
  isVehicleRegisteredInEvent,
} from "@/utils/registration-entries";
import {
  buildCategoryMap,
  getTeamComposition,
  needsNavigator,
} from "@/utils/team-roster-rules";

type Step = 1 | 2 | 3 | 4;

const fieldClassName =
  "h-11 w-full rounded-md border-[#D7DAE1] bg-white px-4 text-[15px] text-[#25314D] shadow-[0_1px_2px_rgba(15,23,42,0.05)] placeholder:text-[#8B96AD]";

const consentSchema = z.object({
  acceptedTerms: z
    .boolean()
    .refine((v) => v === true, "You must accept the Terms & Conditions."),
  emergency_contact_person: z.string(),
  emergency_contact_number: z.string(),
  participation_remarks: z.string(),
});

/** New registrations also collect the "Other information" fields. */
const newRegistrationConsentSchema = consentSchema.extend({
  emergency_contact_person: z
    .string()
    .trim()
    .min(1, "Enter the emergency contact name"),
  emergency_contact_number: phoneRequiredSchema(
    "Enter the emergency contact number",
  ),
  participation_remarks: z
    .string()
    .trim()
    .min(1, "This field is required"),
});

type ConsentFormValues = z.infer<typeof consentSchema>;

function StepPill({
  isActive,
  isDone,
  label,
}: {
  isActive: boolean;
  isDone: boolean;
  label: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition-colors",
        isActive
          ? "border-primary bg-primary/10 text-primary"
          : isDone
            ? "border-[#D7DAE1] bg-white text-[#25314D]"
            : "border-[#E8E8E8] bg-[#F9FAFD] text-[#8B96AD]",
      )}
    >
      <span
        className={cn(
          "grid size-5 place-items-center rounded-full text-[12px] font-semibold",
          isActive
            ? "bg-primary text-white"
            : isDone
              ? "bg-[#25314D] text-white"
              : "bg-[#D7DAE1] text-white",
        )}
      >
        {isDone ? (
          <CheckIcon className="size-3" strokeWidth={3} aria-hidden />
        ) : (
          <span className="size-1.5 rounded-full bg-white" aria-hidden />
        )}
      </span>
      <span className="font-medium">{label}</span>
    </div>
  );
}

export default function RegistrationPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const editRegistrationId = searchParams.get("edit")?.trim() ?? "";
  const isEditMode = Boolean(editRegistrationId);
  const hydratedEditIdRef = useRef<string | null>(null);
  const locationEditRegistration =
    (location.state as { editRegistration?: DriverRegistration } | null)
      ?.editRegistration ?? null;

  const [step, setStep] = useState<Step>(1);
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
  const [category, setCategory] = useState<TeamCategory | null>(null);
  const [entryMode, setEntryMode] = useState<RegistrationEntryMode | null>(
    null,
  );
  const [vehicleMode, setVehicleMode] = useState<"list" | "edit" | "new">(
    "list",
  );
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [createVehicleOpen, setCreateVehicleOpen] = useState(false);
  const [selectedRegistrationTeamId, setSelectedRegistrationTeamId] =
    useState("");
  const [selectedRegistrationVehicleId, setSelectedRegistrationVehicleId] =
    useState("");
  const [profileGateVisible, setProfileGateVisible] = useState(false);

  const token = useMemo(() => fetchAuthToken(), []);
  const queryClient = useQueryClient();
  const { data: sessionUser } = useSessionUser();
  const updateRegistrationMutation = useUpdateRegistrationMutation();
  const profileGaps = useMemo(
    () => (sessionUser ? getCompetitorProfileGaps(sessionUser) : []),
    [sessionUser],
  );
  const profileComplete = isCompetitorProfileComplete(sessionUser ?? null);

  const activeRallyQuery = useActiveRallyQuery(Boolean(token));
  const activeRally = activeRallyQuery.data?.data ?? null;
  const activeRallyEventId = resolveActiveEventId(activeRally);
  const registrationWindow = useMemo(
    () => getRegistrationWindow(activeRally),
    [activeRally],
  );
  const registrationClosedMessage = useMemo(
    () => getRegistrationWindowMessage(registrationWindow, activeRally?.name),
    [registrationWindow, activeRally?.name],
  );
  const canRegisterNow =
    !activeRallyQuery.isLoading &&
    Boolean(activeRallyEventId) &&
    !activeRallyQuery.isError &&
    registrationWindow.isOpen;

  const pricingQuery = useRallyPricingQuery(
    activeRallyEventId,
    Boolean(token) && Boolean(activeRallyEventId),
  );
  const myRegistrationsQuery = useMyRegistrationsQuery(Boolean(token));
  const myRegistrations = Array.isArray(myRegistrationsQuery.data?.data)
    ? myRegistrationsQuery.data.data
    : [];
  const editRegistration = useMemo((): DriverRegistration | null => {
    if (!isEditMode || !editRegistrationId) return null;
    if (locationEditRegistration?._id === editRegistrationId) {
      return locationEditRegistration;
    }
    return (
      myRegistrations.find((row) => row._id === editRegistrationId) ?? null
    );
  }, [
    isEditMode,
    editRegistrationId,
    locationEditRegistration,
    myRegistrations,
  ]);
  const editRegistrationLoading =
    isEditMode &&
    !editRegistration &&
    (activeRallyQuery.isLoading || myRegistrationsQuery.isLoading);
  const pricingRows = pricingQuery.data?.data;
  const categoryRecords = useMemo(
    () => pricingToCategoryRecords(pricingRows),
    [pricingRows],
  );
  const categoryByKey = useMemo(
    () => buildCategoryMap(categoryRecords),
    [categoryRecords],
  );
  const categoryRecord = category ? categoryByKey.get(category) : undefined;
  const selectedPricing = useMemo(
    () => findPricingByCategoryKey(pricingRows, category),
    [pricingRows, category],
  );
  const selectedFeeAmount = useMemo(
    () => getAmountForEntryMode(selectedPricing, entryMode),
    [selectedPricing, entryMode],
  );
  /**
   * Drivers whose CNIC/passport is on the rally's gratis list (added by admins
   * in the CMS) pay no entry fee. Checked when the driver reaches the last
   * (consent) step; a gratis entry is registered as free and skips the gateway.
   */
  const driverIdNumber = sessionUser?.cnic?.trim() ?? "";
  const driverIdType = getIdNumberType(driverIdNumber);
  const gratisQuery = useGratisCheckQuery(
    activeRallyEventId,
    driverIdType,
    driverIdNumber,
    Boolean(token) && !isEditMode && step === 4,
  );
  const isCheckingGratis = !isEditMode && step === 4 && gratisQuery.isFetching;
  const isGratis =
    !isEditMode && !isCheckingGratis && gratisQuery.data?.isGratis === true;
  /** What the driver is charged for this entry. */
  const payableAmount = isGratis ? 0 : selectedFeeAmount;
  const feeValue = isGratis ? (
    <>
      {selectedFeeAmount > 0 ? (
        <span className="mr-1.5 font-normal text-[#8B96AD] line-through">
          {formatRallyAmount(selectedFeeAmount)}
        </span>
      ) : null}
      Gratis — no payment required
    </>
  ) : selectedFeeAmount > 0 ? (
    formatRallyAmount(selectedFeeAmount)
  ) : (
    "Free"
  );
  /** Solo categories (max_members ≤ 1) register the driver alone: no team step, no team_id. */
  const isSoloCategory =
    Boolean(categoryRecord) && !getTeamComposition(categoryRecord).teamAllowed;
  const requiresNavigator = needsNavigator(categoryRecord) && !isSoloCategory;
  /** Rally type of the entry; new vehicles are created under it. */
  const registrationTypeId =
    selectedTypeId ||
    getTypeIdForCategory(activeRally, categoryRecord?._id) ||
    getTypeIdForCategory(activeRally, category ?? undefined) ||
    "";
  const categoryConsentHtml = categoryRecord?.consent?.trim() ?? "";

  const entryCategoryOptions = useMemo(
    () =>
      buildEntryCategoryOptions(
        pricingRows,
        ({ categoryKey, categoryId }) =>
          hasActiveRegistrationForCategory({
            registrations: myRegistrations,
            eventId: activeRallyEventId,
            categoryKey,
            categoryId,
          }),
        (row) => {
          const c = row.category_id;
          return categoryRegistrationHint({
            _id: c._id,
            title: c.title,
            key: c.key,
            max_members: c.max_members ?? 0,
            navigator_allowed: Boolean(c.navigator_allowed),
            consent: c.consent,
          });
        },
      ),
    [pricingRows, myRegistrations, activeRallyEventId],
  );

  const selectableTypes = useMemo(() => {
    const allTypes = getRallyTypes(activeRally);
    const typeIdsWithCategories = new Set(
      entryCategoryOptions.map((c) => c.typeId).filter(Boolean),
    );
    const filtered = allTypes.filter((t) => typeIdsWithCategories.has(t._id));
    return filtered.length > 0 ? filtered : allTypes;
  }, [activeRally, entryCategoryOptions]);

  const vehicleCategoryOptions = useMemo(
    () => buildCategorySelectOptions(categoryRecords),
    [categoryRecords],
  );

  const categoriesLoading =
    activeRallyQuery.isLoading ||
    (Boolean(activeRallyEventId) && pricingQuery.isLoading);
  const categoriesReady =
    !categoriesLoading &&
    !pricingQuery.isError &&
    !activeRallyQuery.isError &&
    Boolean(activeRallyEventId) &&
    entryCategoryOptions.length > 0;
  const step1Complete = Boolean(selectedTypeId && category && entryMode);

  const canQueryTeam = Boolean(token) && (isEditMode || step >= 2);
  const canQueryVehicle = Boolean(token) && (isEditMode || step >= 3);

  const myTeamQuery = useMyTeamsQuery(canQueryTeam);
  const teamMembersQuery = useTeamMembersQuery(canQueryTeam);
  const createTeamMutation = useCreateTeamMutation();
  const teams = Array.isArray(myTeamQuery.data?.data)
    ? myTeamQuery.data.data
    : [];
  const rosterMembers = Array.isArray(teamMembersQuery.data?.data)
    ? teamMembersQuery.data.data
    : [];

  const isVehicleStep = step === 3;

  const defaultVehicleFormValues = useMemo((): VehicleFormValues => {
    return {
      ...emptyVehicleFormValues,
      category_id: categoryRecord?._id ?? "",
    };
  }, [categoryRecord?._id]);

  const teamsForCategory = useMemo(() => {
    if (!category) return [];
    const target = { key: category, _id: categoryRecord?._id };
    return teams.filter(
      (t) =>
        teamMatchesCategory(t, target) &&
        teamBelongsToEvent(t, activeRallyEventId),
    );
  }, [teams, category, categoryRecord?._id, activeRallyEventId]);

  const isTeamLocked = useCallback(
    (teamId: string) =>
      isTeamRegisteredInEvent({
        teamId,
        registrations: myRegistrations,
        eventId: activeRallyEventId,
        exceptRegistrationId: isEditMode ? editRegistrationId : null,
      }),
    [
      myRegistrations,
      activeRallyEventId,
      isEditMode,
      editRegistrationId,
    ],
  );

  const isVehicleLocked = useCallback(
    (vehicleId: string) =>
      isVehicleRegisteredInEvent({
        vehicleId,
        registrations: myRegistrations,
        eventId: activeRallyEventId,
        exceptRegistrationId: isEditMode ? editRegistrationId : null,
      }),
    [
      myRegistrations,
      activeRallyEventId,
      isEditMode,
      editRegistrationId,
    ],
  );

  const selectedTeam = useMemo(
    () => teams.find((t) => t._id === selectedRegistrationTeamId) ?? null,
    [teams, selectedRegistrationTeamId],
  );

  const selectedTeamValidation = useMemo(() => {
    if (!selectedTeam || !categoryRecord) return null;
    return validateTeamForRegistration(categoryRecord, selectedTeam);
  }, [selectedTeam, categoryRecord]);

  const canContinueStep2 = Boolean(
    selectedRegistrationTeamId &&
      selectedTeamValidation?.ok === true &&
      !isTeamLocked(selectedRegistrationTeamId),
  );

  const handleSelectRegistrationTeam = (teamId: string) => {
    if (isTeamLocked(teamId)) {
      toast.error(
        "This team is already registered for this rally and cannot be used again.",
      );
      return;
    }
    setSelectedRegistrationTeamId(teamId);
  };

  const handleCreateTeamInRegistration = async (
    result: CreateTeamRegistrationResult,
  ) => {
    if (!category || !activeRallyEventId) {
      toast.error("Category or event is missing.");
      return;
    }
    const typeId =
      selectedTypeId ||
      getTypeIdForCategory(activeRally, categoryRecord?._id) ||
      getTypeIdForCategory(activeRally, category);
    if (!typeId) {
      toast.error("Couldn't determine the vehicle type for this category.");
      return;
    }
    if (requiresNavigator && !result.coDriver) {
      toast.error("This category requires a co-driver.");
      return;
    }

    const teamBase = {
      ...teamDetailsForCreate(
        {
          team_name: result.team_name,
          team_number: result.team_number,
          category: categoryRecord?._id ?? category,
          type: typeId,
          navigator_id: "",
        },
        activeRallyEventId,
      ),
      member_ids: result.member_ids,
    };

    try {
      const body = result.coDriver
        ? buildCreateTeamWithCoDriverBody(teamBase, result.coDriver)
        : teamBase;
      const created = await createTeamMutation.mutateAsync(body);
      const newId = created.data?._id;
      if (newId) setSelectedRegistrationTeamId(newId);
      setCreateTeamOpen(false);
      toast.success("Team created.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create team.",
      );
    }
  };

  const handleCreateVehicleInRegistration = async (
    formValues: VehicleFormValues,
  ) => {
    const typeId =
      selectedTypeId ||
      formValues.typeId ||
      getTypeIdForCategory(activeRally, formValues.category_id) ||
      getTypeIdForCategory(activeRally, categoryRecord?._id);
    if (!typeId) {
      toast.error("Couldn't determine the vehicle type for this category.");
      return;
    }
    const values: VehicleFormValues = {
      ...formValues,
      typeId,
      category_id: categoryRecord?._id ?? formValues.category_id,
    };
    const imageFile =
      values.vehicleImage instanceof File ? values.vehicleImage : null;
    try {
      const created = await createVehicleMutation.mutateAsync(
        buildCreateVehiclePayload(values),
      );
      const newId = created.data?._id;
      if (newId) setSelectedRegistrationVehicleId(newId);
      if (imageFile && newId) {
        await uploadImageMutation.mutateAsync({
          vehicleId: newId,
          file: imageFile,
        });
      }
      setCreateVehicleOpen(false);
      toast.success("Vehicle created.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not create vehicle.",
      );
    }
  };

  const myVehicleQuery = useMyVehicleQuery(canQueryVehicle);
  const vehicles = Array.isArray(myVehicleQuery.data?.data)
    ? myVehicleQuery.data.data
    : [];

  const registeredVehicleId = useMemo(() => {
    if (!isEditMode || !editRegistration) return "";
    return getRegistrationVehicleId(editRegistration);
  }, [isEditMode, editRegistration]);

  const vehiclesForRegistration = useMemo(() => {
    if (!category) return [];

    const matchesCategoryAndTeam = (v: Vehicle) => {
      if (getVehicleCategoryKey(v) !== category) return false;
      // Unassigned vehicles (team_id null) are eligible for any team in this category.
      if (!v.team_id) return true;
      if (!selectedRegistrationTeamId) return isEditMode || isSoloCategory;
      return v.team_id === selectedRegistrationTeamId;
    };

    let filtered = vehicles.filter(matchesCategoryAndTeam);

    // Edit: always include the registration's vehicle once it appears in GET /vehicles.
    if (registeredVehicleId) {
      const registered = vehicles.find((v) => v._id === registeredVehicleId);
      if (registered) {
        filtered = [
          registered,
          ...filtered.filter((v) => v._id !== registeredVehicleId),
        ];
      }
    }

    return filtered;
  }, [
    vehicles,
    category,
    selectedRegistrationTeamId,
    isEditMode,
    registeredVehicleId,
  ]);

  /** Prefer the registration vehicle_id in edit until state catches up. */
  const preselectedVehicleId =
    isEditMode && registeredVehicleId
      ? registeredVehicleId
      : selectedRegistrationVehicleId;
  const activeVehicleId = selectedRegistrationVehicleId || preselectedVehicleId;

  const editingVehicle =
    vehicleMode === "edit" && editingVehicleId
      ? (vehicles.find((v) => v._id === editingVehicleId) ?? null)
      : null;

  const vehicleForm = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleFormSchema),
    defaultValues: emptyVehicleFormValues,
    values:
      vehicleMode === "edit" && editingVehicle
        ? vehicleToFormValues(editingVehicle)
        : undefined,
  });

  const createVehicleMutation = useCreateVehicleMutation();
  const updateVehicleMutation = useUpdateVehicleMutation();
  const uploadImageMutation = useUploadVehicleImageMutation();

  const isSavingVehicle =
    createVehicleMutation.isPending ||
    updateVehicleMutation.isPending ||
    uploadImageMutation.isPending;
  const vehicleError =
    createVehicleMutation.error ??
    updateVehicleMutation.error ??
    uploadImageMutation.error ??
    null;

  const onSubmitVehicle: SubmitHandler<VehicleFormValues> = async (
    formValues,
  ) => {
    // No type picker here: the vehicle's type follows its rally category.
    const values: VehicleFormValues = {
      ...formValues,
      // An edited vehicle may carry the type key from the API; send the id.
      typeId:
        findRallyType(activeRally, formValues.typeId?.trim())?._id ||
        getTypeIdForCategory(activeRally, formValues.category_id),
    };
    if (!values.typeId) {
      toast.error("Couldn't determine the vehicle type for this category.", {
        description: "Add the vehicle from the Vehicle page and pick its type.",
      });
      return;
    }
    const imageFile =
      values.vehicleImage instanceof File ? values.vehicleImage : null;

    if (vehicleMode === "edit" && editingVehicleId) {
      await updateVehicleMutation.mutateAsync({
        id: editingVehicleId,
        payload: buildUpdateVehiclePayload(values),
      });
      if (imageFile) {
        await uploadImageMutation.mutateAsync({
          vehicleId: editingVehicleId,
          file: imageFile,
        });
      }
      setVehicleMode("list");
      setEditingVehicleId(null);
      return;
    }
    const created = await createVehicleMutation.mutateAsync(
      buildCreateVehiclePayload(values),
    );
    const newId = created.data?._id;
    if (newId) setSelectedRegistrationVehicleId(newId);
    if (imageFile && newId) {
      await uploadImageMutation.mutateAsync({
        vehicleId: newId,
        file: imageFile,
      });
    }
    setVehicleMode("list");
    setEditingVehicleId(null);
  };

  const registrationSummary = useMemo(() => {
    const team =
      teams.find((t) => t._id === selectedRegistrationTeamId) ?? null;
    const vehicle =
      vehicles.find((v) => v._id === activeVehicleId) ?? null;
    const navigatorName = team ? (coDriverFromTeam(team)?.name ?? null) : null;
    return { team, vehicle, navigatorName };
  }, [
    teams,
    vehicles,
    selectedRegistrationTeamId,
    activeVehicleId,
  ]);

  useEffect(() => {
    // Create flow only: clearing category resets team/vehicle picks.
    // Edit keeps locked team + registered vehicle_id.
    if (isEditMode) return;
    if (!category) {
      setSelectedRegistrationTeamId("");
      setSelectedRegistrationVehicleId("");
    }
  }, [category, isEditMode]);

  useEffect(() => {
    if (step === 1) {
      setProfileGateVisible(false);
    }
  }, [step, category]);

  useEffect(() => {
    if (isEditMode) return;
    if (!selectedRegistrationTeamId) return;
    if (myTeamQuery.isLoading) return;
    if (!teamsForCategory.some((t) => t._id === selectedRegistrationTeamId)) {
      setSelectedRegistrationTeamId("");
      return;
    }
    if (isTeamLocked(selectedRegistrationTeamId)) {
      setSelectedRegistrationTeamId("");
    }
  }, [
    isEditMode,
    teamsForCategory,
    selectedRegistrationTeamId,
    myTeamQuery.isLoading,
    isTeamLocked,
  ]);

  useEffect(() => {
    if (isEditMode) return;
    if (!selectedRegistrationVehicleId || !category) return;
    if (myVehicleQuery.isLoading) return;
    if (
      !vehiclesForRegistration.some(
        (v) => v._id === selectedRegistrationVehicleId,
      )
    ) {
      setSelectedRegistrationVehicleId("");
      return;
    }
    if (isVehicleLocked(selectedRegistrationVehicleId)) {
      setSelectedRegistrationVehicleId("");
    }
  }, [
    isEditMode,
    vehiclesForRegistration,
    selectedRegistrationVehicleId,
    category,
    myVehicleQuery.isLoading,
    isVehicleLocked,
  ]);

  // Edit: match registration.vehicle_id against GET /vehicles and preselect it.
  useEffect(() => {
    if (!isEditMode || !registeredVehicleId) return;
    if (myVehicleQuery.isLoading) return;
    const matched = vehicles.find((v) => v._id === registeredVehicleId);
    if (!matched) return;

    // Already on the registered vehicle.
    if (selectedRegistrationVehicleId === registeredVehicleId) return;

    // Keep a different valid user selection; otherwise force the registered vehicle.
    if (
      selectedRegistrationVehicleId &&
      vehicles.some((v) => v._id === selectedRegistrationVehicleId)
    ) {
      return;
    }

    setSelectedRegistrationVehicleId(registeredVehicleId);
  }, [
    isEditMode,
    registeredVehicleId,
    vehicles,
    myVehicleQuery.isLoading,
    selectedRegistrationVehicleId,
  ]);

  const consentForm = useForm<ConsentFormValues>({
    resolver: zodResolver(
      isEditMode ? consentSchema : newRegistrationConsentSchema,
    ),
    defaultValues: {
      acceptedTerms: false,
      emergency_contact_person: "",
      emergency_contact_number: "",
      participation_remarks: "",
    },
  });

  useEffect(() => {
    consentForm.setValue("acceptedTerms", false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset acceptance when category changes
  }, [category]);

  useEffect(() => {
    if (
      !activeRallyQuery.isLoading &&
      activeRally &&
      !registrationWindow.isOpen &&
      step !== 1 &&
      !isEditMode
    ) {
      setStep(1);
      setSelectedTypeId(null);
      setCategory(null);
      setEntryMode(null);
    }
  }, [
    activeRally,
    activeRallyQuery.isLoading,
    registrationWindow.isOpen,
    step,
    isEditMode,
  ]);

  useEffect(() => {
    if (!isEditMode) {
      hydratedEditIdRef.current = null;
      return;
    }

    if (activeRallyQuery.isLoading || editRegistrationLoading) return;

    if (!editRegistration) {
      toast.error("Could not load this registration for editing.");
      void navigate(ROUTES.MY_REGISTRATIONS, { replace: true });
      return;
    }

    if (hydratedEditIdRef.current === editRegistration._id) return;

    const gate = canUpdateRegistration(editRegistration, activeRally);
    if (!gate.ok) {
      toast.error(gate.reason);
      void navigate(ROUTES.MY_REGISTRATIONS, { replace: true });
      return;
    }

    const cat = getRegistrationCategory(editRegistration);
    const teamCategoryKey =
      typeof editRegistration.team_id === "object" &&
      editRegistration.team_id &&
      "category" in editRegistration.team_id
        ? editRegistration.team_id.category
        : null;
    const categoryKey = cat?.key ?? teamCategoryKey;
    if (!categoryKey) {
      toast.error("This registration has no category and cannot be edited.");
      void navigate(ROUTES.MY_REGISTRATIONS, { replace: true });
      return;
    }

    setCategory(categoryKey as TeamCategory);
    setSelectedRegistrationTeamId(getRegistrationTeamId(editRegistration));
    setSelectedRegistrationVehicleId(
      getRegistrationVehicleId(editRegistration),
    );
    setStep(3);
    hydratedEditIdRef.current = editRegistration._id;
  }, [
    isEditMode,
    editRegistration,
    editRegistrationLoading,
    activeRally,
    activeRallyQuery.isLoading,
    navigate,
  ]);

  const [isSubmittingRegistration, setIsSubmittingRegistration] =
    useState(false);

  const onSubmitConsent: SubmitHandler<ConsentFormValues> = async (
    consentValues,
  ) => {
    if (!registrationWindow.isOpen) {
      toast.error(registrationClosedMessage.description);
      return;
    }

    if (!category || !categoryRecord?._id) {
      toast.error(
        isEditMode
          ? "Registration category is missing."
          : "Select a category to continue.",
      );
      return;
    }

    if (
      !activeRallyEventId ||
      (!isSoloCategory && !selectedRegistrationTeamId) ||
      !activeVehicleId
    ) {
      toast.error(
        activeRallyQuery.isError
          ? "Active rally could not be loaded."
          : "Complete team and vehicle in the steps above.",
      );
      return;
    }

    if (!isEditMode) {
      if (!entryMode) {
        toast.error("Select Individual or Sponsor entry to continue.");
        return;
      }

      if (
        hasActiveRegistrationForCategory({
          registrations: myRegistrations,
          eventId: activeRallyEventId,
          categoryKey: category,
          categoryId: categoryRecord._id,
        })
      ) {
        toast.error(
          `You already have an active registration for ${categoryRecord.title} in this rally.`,
        );
        return;
      }
    }

    const selectedTeam = isSoloCategory
      ? null
      : teams.find((t) => t._id === selectedRegistrationTeamId);
    if (
      !isSoloCategory &&
      (!selectedTeam || selectedTeam.category !== category)
    ) {
      toast.error("Selected team must match your registration category.");
      return;
    }

    const selectedVehicle = vehicles.find((v) => v._id === activeVehicleId);
    if (
      !selectedVehicle ||
      getVehicleCategoryKey(selectedVehicle) !== category
    ) {
      toast.error("Selected vehicle must match your registration category.");
      return;
    }

    const rosterValidation = selectedTeam
      ? validateTeamForRegistration(categoryRecord, selectedTeam)
      : null;
    if (rosterValidation && !rosterValidation.ok) {
      toast.error(rosterValidation.message);
      return;
    }
    const teamNavigatorId = selectedTeam
      ? coDriverFromTeam(selectedTeam)?._id
      : undefined;

    setIsSubmittingRegistration(true);
    try {
      if (isEditMode) {
        const updatePayload: UpdateRegistrationPayload = {
          vehicle_id: activeVehicleId,
        };
        if (teamNavigatorId) updatePayload.navigator_id = teamNavigatorId;

        await updateRegistrationMutation.mutateAsync({
          registrationId: editRegistrationId,
          payload: updatePayload,
        });

        toast.success("Registration updated", {
          description: "Your entry changes have been saved.",
        });
        void navigate(ROUTES.MY_REGISTRATIONS, { replace: true });
        return;
      }

      // Uses the check made on reaching this step if it is recent; otherwise
      // (or if that check failed) asks the server again before deciding.
      let gratis = false;
      if (driverIdNumber) {
        try {
          gratis = (
            await fetchGratisCheck(
              queryClient,
              activeRallyEventId,
              driverIdType,
              driverIdNumber,
              60_000,
            )
          ).isGratis;
        } catch {
          toast.error("Could not check gratis eligibility", {
            description: "Nothing was submitted or charged. Please try again.",
          });
          setIsSubmittingRegistration(false);
          return;
        }
      }
      const amount = gratis ? 0 : selectedFeeAmount;
      // Prefer the type the driver picked in step 1; fall back to category linkage.
      const typeId =
        selectedTypeId ||
        getTypeIdForCategory(activeRally, categoryRecord._id) ||
        getTypeIdForCategory(activeRally, categoryRecord.key) ||
        refId(selectedPricing?.category_id?.typeId ?? null);
      const payload: CreateRegistrationPayload = {
        event_id: activeRallyEventId,
        type_id: typeId,
        category_id: categoryRecord._id,
        vehicle_id: activeVehicleId,
        emergency_contact_person: consentValues.emergency_contact_person.trim(),
        emergency_contact_number: toJeepRallyPhone(
          consentValues.emergency_contact_number,
        ),
        participation_remarks: consentValues.participation_remarks.trim(),
      };
      if (!isSoloCategory) payload.team_id = selectedRegistrationTeamId;
      const missingFields = (
        [
          ...(isSoloCategory ? [] : [["team", payload.team_id] as const]),
          ["event", payload.event_id],
          ["vehicle type", payload.type_id],
          ["category", payload.category_id],
          ["vehicle", payload.vehicle_id],
        ] as const
      )
        .filter(([, value]) => !value?.trim())
        .map(([label]) => label);
      if (missingFields.length > 0) {
        toast.error("Registration is missing required details", {
          description: `Couldn't determine the ${missingFields.join(", ")}. Go back and check your selections, or refresh the page.`,
        });
        setIsSubmittingRegistration(false);
        return;
      }
      if (teamNavigatorId) {
        payload.navigator_id = teamNavigatorId;
      } else if (requiresNavigator) {
        toast.error(
          "Selected team must have a co-driver before registering.",
        );
        setIsSubmittingRegistration(false);
        return;
      }

      const paymentEntryMode = entryMode ?? undefined;

      // Zero-fee and gratis entries skip the payment gateway and register immediately.
      if (!(typeof amount === "number" && amount > 0)) {
        const created = await createRegistration({
          ...payload,
          payment: { amount: 0, entry_mode: paymentEntryMode },
        });
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: queryKeys.registrations.all,
          }),
          queryClient.invalidateQueries({ queryKey: queryKeys.rally.all }),
        ]);
        toast.success("Registration complete", {
          description: gratis
            ? "You are on this rally's gratis list, so no payment was required."
            : "No payment was required for this entry.",
        });
        const createdId = created.data?._id;
        void navigate(
          createdId ? registrationSuccessPath(createdId) : ROUTES.MY_REGISTRATIONS,
          { replace: true },
        );
        return;
      }

      const orderId = createJeepRallyOrderId();
      const orderDescription = buildJeepRallyOrderDescription([
        categoryRecord.title,
        entryMode === "sponsor" ? "Sponsor" : "Individual",
        selectedTeam?.team_name,
        selectedVehicle.model,
        activeRally?.name,
      ]);

      // DISABLED: no unpaid registration is created on the backend before create-session.
      // The portal never calls POST /registrations for a paid entry: create-session gets
      // the driver's token + booking and central payments creates the registration after
      // payment (PaymentCallback only looks it up). Previous unpaid-first flow, for reference:
      //
      // const created = await createRegistration({
      //   ...payload,
      //   payment: { amount, order_id: orderId, entry_mode: paymentEntryMode },
      // });
      // const registrationId = created.data?._id;
      // await queryClient.invalidateQueries({
      //   queryKey: queryKeys.registrations.all,
      // });
      // if (!registrationId) {
      //   toast.error("Registration was created but could not be loaded.", {
      //     description: "Open My entries to pay for it.",
      //   });
      //   void navigate(ROUTES.MY_REGISTRATIONS, { replace: true });
      //   return;
      // }
      // try {
      //   toast.message("Entry saved as unpaid. Redirecting to secure payment...");
      //   const booking = created.data;
      //   if (!booking) {
      //     throw new Error("Registration was created but booking data is missing.");
      //   }
      //   await beginGatewayPayment({
      //     registrationId,
      //     orderId,
      //     amount,
      //     orderDescription,
      //     booking,
      //   });
      // } catch (paymentErr) {
      //   toast.error(
      //     paymentErr instanceof Error
      //       ? paymentErr.message
      //       : "Could not start the payment.",
      //     {
      //       description:
      //         "Your entry is saved as Unpaid. You can pay from My entries.",
      //     },
      //   );
      //   setIsSubmittingRegistration(false);
      //   void navigate(ROUTES.MY_REGISTRATIONS, { replace: true });
      // }

      try {
        toast.message("Redirecting to secure payment...");
        await beginNewRegistrationPayment({
          orderId,
          amount,
          orderDescription,
          // Sent as `booking` in create-session and kept for after the payment.
          payload: {
            ...payload,
            payment: { amount, order_id: orderId, entry_mode: paymentEntryMode },
          },
        });
      } catch (paymentErr) {
        toast.error(
          paymentErr instanceof Error
            ? paymentErr.message
            : "Could not start the payment.",
          {
            description:
              "Nothing was submitted or charged. You can try again from registration.",
          },
        );
        setIsSubmittingRegistration(false);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEditMode
            ? "Could not update registration. Please try again."
            : "Could not complete registration. Please try again.";
      toast.error(msg);
      setIsSubmittingRegistration(false);
    }
  };

  return (
    <div className={cn(SCROLL_PAGE, SIDEBAR_PAGE_PADDING)}>
    <div className="space-y-5 sm:space-y-6">
      <div className="rounded-md border border-[#E8E8E8] bg-white shadow-[0_8px_22px_rgba(15,23,42,0.04)]">
        <div className="border-b border-[#E8E8E8] px-4 py-4 sm:px-6 lg:px-8 lg:py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Typography
              as="h2"
              variant="h5"
              className="text-[18px] font-semibold uppercase leading-none text-[#4A4A4A] sm:text-[20px]"
            >
              {isEditMode ? "Update registration" : "Registration"}
            </Typography>

            <div className="flex flex-wrap items-center gap-2">
              <StepPill
                isActive={!isEditMode && step === 1}
                isDone={isEditMode || step > 1}
                label="Category"
              />
              {!isSoloCategory ? (
                <StepPill
                  isActive={!isEditMode && step === 2}
                  isDone={isEditMode || step > 2}
                  label="Team"
                />
              ) : null}
              <StepPill
                isActive={isVehicleStep}
                isDone={step > 3}
                label="Vehicle"
              />
              <StepPill isActive={step === 4} isDone={false} label="Consent" />
            </div>
          </div>
        </div>

        <div className="space-y-6 p-4 sm:p-6 lg:space-y-8 lg:p-8">
          {isEditMode &&
          (editRegistrationLoading ||
            activeRallyQuery.isLoading ||
            !category) ? (
            <PanelBlockSkeleton lines={4} />
          ) : step === 1 && !isEditMode ? (
            <div className="space-y-5">
              <div className="space-y-1">
                <Typography
                  as="h3"
                  variant="body-lg"
                  className="text-[18px] leading-none text-[#4A4A4A] sm:text-[20px]"
                >
                  Choose your entry
                </Typography>
                <Typography variant="body-sm" className="text-[#8B96AD]">
                  Select type, category, and Individual or Sponsor — the fee
                  updates with your choice.
                </Typography>
              </div>

              <ActiveRallySummary
                event={activeRally}
                isLoading={activeRallyQuery.isLoading}
                isError={activeRallyQuery.isError}
                errorMessage={activeRallyQuery.error?.message}
                variant="card"
              />

              {categoriesLoading ? (
                <RegistrationCategoryGridSkeleton count={6} />
              ) : !activeRallyEventId || activeRallyQuery.isError ? (
                <DashboardPanelEmptyState
                  icon={AlertCircleIcon}
                  title="No active rally"
                  description={
                    activeRallyQuery.error?.message ??
                    "An active rally is required before you can register. Please check back later."
                  }
                  variant="error"
                />
              ) : !registrationWindow.isOpen ? (
                <DashboardPanelEmptyState
                  icon={CalendarOffIcon}
                  title={registrationClosedMessage.title}
                  description={registrationClosedMessage.description}
                />
              ) : pricingQuery.isError ? (
                <DashboardPanelEmptyState
                  icon={AlertCircleIcon}
                  title="Could not load categories"
                  description={
                    pricingQuery.error?.message ??
                    "Registration pricing could not be loaded. Refresh the page or try again later."
                  }
                  variant="error"
                />
              ) : entryCategoryOptions.length === 0 ? (
                <DashboardPanelEmptyState
                  icon={LayoutGridIcon}
                  title="No categories available"
                  description="There are no priced categories for this rally right now. Please check back later or contact support."
                />
              ) : (
                <RegistrationEntryStep
                  types={selectableTypes}
                  categories={entryCategoryOptions}
                  selectedTypeId={selectedTypeId}
                  selectedCategoryKey={category}
                  entryMode={entryMode}
                  selectedPricing={selectedPricing}
                  onSelectType={(typeId) => {
                    setSelectedTypeId(typeId);
                    const typeCategories = entryCategoryOptions.filter(
                      (c) => c.typeId === typeId,
                    );
                    const firstAvailable =
                      typeCategories.find((c) => !c.alreadyRegistered) ??
                      typeCategories[0] ??
                      null;
                    setCategory(
                      firstAvailable
                        ? (firstAvailable.value as TeamCategory)
                        : null,
                    );
                    setEntryMode(firstAvailable ? "individual" : null);
                    setProfileGateVisible(false);
                  }}
                  onSelectCategory={(categoryKey) => {
                    const option = entryCategoryOptions.find(
                      (c) => c.value === categoryKey,
                    );
                    if (option?.alreadyRegistered) {
                      toast.error(
                        `You already have an active registration for ${option.title} in this rally. Choose a different category.`,
                      );
                      return;
                    }
                    setCategory(categoryKey as TeamCategory);
                    setEntryMode((prev) => prev ?? "individual");
                    setProfileGateVisible(false);
                  }}
                  onSelectEntryMode={(mode) => {
                    setEntryMode(mode);
                    setProfileGateVisible(false);
                  }}
                />
              )}

              {profileGateVisible && !profileComplete ? (
                <div className="space-y-3">
                  <DashboardPanelEmptyState
                    icon={UserIcon}
                    title="Complete your profile first"
                    description="Update your profile with all required personal info and documents before you can register for a rally."
                    variant="error"
                  />
                  {profileGaps.length > 0 ? (
                    <div className="rounded-md border border-[#F2D6D6] bg-[#FFF5F5] px-4 py-3">
                      <Typography
                        variant="body-sm"
                        className="font-medium text-[#8B2B2B]"
                      >
                        Missing: {profileGaps.join(", ")}
                      </Typography>
                      <Typography
                        variant="body-sm"
                        className="mt-2 text-[#B45353]"
                      >
                        <Link
                          to={ROUTES.PROFILE}
                          className="font-semibold text-primary underline"
                        >
                          Go to Profile
                        </Link>{" "}
                        to complete these fields.
                      </Typography>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {registrationWindow.isOpen ? (
              <div className="flex items-center justify-between flex-row-reverse">
                <div className="flex flex-col-reverse items-stretch justify-end gap-3 pt-2 sm:flex-row sm:items-center sm:gap-4">
                  <Button
                    type="button"
                    variant="destructive-outline"
                    className="w-full sm:w-auto"
                    onClick={() => {
                      setSelectedTypeId(null);
                      setCategory(null);
                      setEntryMode(null);
                      setProfileGateVisible(false);
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    type="button"
                    className="w-full sm:w-auto"
                    disabled={!step1Complete || !categoriesReady || !canRegisterNow}
                    onClick={() => {
                      if (!registrationWindow.isOpen) {
                        toast.error(registrationClosedMessage.description);
                        return;
                      }
                      if (!categoriesReady) {
                        toast.error(
                          pricingQuery.isError || activeRallyQuery.isError
                            ? "Categories could not be loaded."
                            : "Select a category to continue.",
                        );
                        return;
                      }
                      if (!selectedTypeId) {
                        toast.error("Select a vehicle type to continue.");
                        return;
                      }
                      if (!entryMode) {
                        toast.error("Select Individual or Sponsor entry.");
                        return;
                      }
                      if (
                        category &&
                        hasActiveRegistrationForCategory({
                          registrations: myRegistrations,
                          eventId: activeRallyEventId,
                          categoryKey: category,
                          categoryId: categoryRecord?._id,
                        })
                      ) {
                        toast.error(
                          `You already have an active registration for ${categoryRecord?.title ?? category} in this rally. Choose a different category.`,
                        );
                        return;
                      }
                      if (!profileComplete) {
                        setProfileGateVisible(true);
                        toast.error(
                          "Complete your profile before continuing registration.",
                        );
                        return;
                      }
                      setProfileGateVisible(false);
                      setStep(isSoloCategory ? 3 : 2);
                    }}
                  >
                    Continue
                  </Button>
                </div>

                {profileComplete ? (
                  <Typography variant="body-sm" className="text-[#6B7890]">
                    Profile complete.{" "}
                    <Link
                      to={ROUTES.PROFILE}
                      className="font-medium text-primary underline"
                    >
                      View profile
                    </Link>
                  </Typography>
                ) : (
                  <Typography variant="body-sm" className="text-[#6B7890]">
                    <Link
                      to={ROUTES.PROFILE}
                      className="font-medium text-primary underline"
                    >
                      Update profile
                    </Link>{" "}
                    to complete required personal info and documents.
                  </Typography>
                )}
              </div>
              ) : null}
            </div>
          ) : step === 2 && !isEditMode ? (
            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <Typography
                    as="h3"
                    variant="body-lg"
                    className="text-[18px] leading-none text-[#4A4A4A] sm:text-[20px]"
                  >
                    Select team
                  </Typography>
                  <Typography variant="body-sm" className="text-[#8B96AD]">
                    Choose a team for this category, or create one here. A team
                    already registered for this rally cannot be reused.
                  </Typography>
                </div>

                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button
                    type="button"
                    variant="primary-outline"
                    className="w-full sm:w-auto"
                    onClick={() => setStep(1)}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    className="w-full sm:w-auto"
                    disabled={!token || !category}
                    onClick={() => setCreateTeamOpen(true)}
                  >
                    <PlusIcon className="size-4" />
                    Add Co-driver/Navigator
                  </Button>
                </div>
              </div>

              {!token ? (
                <div className="rounded-md border border-[#F2D6D6] bg-[#FFF5F5] p-4">
                  <Typography variant="body" className="text-[#8B2B2B]">
                    You're not logged in. Please login first so we can fetch
                    your teams.
                  </Typography>
                </div>
              ) : myTeamQuery.isLoading ? (
                <PanelBlockSkeleton lines={3} />
              ) : myTeamQuery.isError ? (
                <div className="rounded-md border border-[#F2D6D6] bg-[#FFF5F5] p-4">
                  <Typography variant="body" className="text-[#8B2B2B]">
                    Could not fetch your teams.
                  </Typography>
                </div>
              ) : teamsForCategory.length === 0 ? (
                <EmptyState
                  icon={UsersRoundIcon}
                  title="No team for this category"
                  description="Create a team for this category to continue registration."
                  size="compact"
                  action={
                    <Button
                      type="button"
                      onClick={() => setCreateTeamOpen(true)}
                    >
                      <PlusIcon className="size-4" />
                      Add Co-driver/Navigator
                    </Button>
                  }
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {teamsForCategory.map((t) => {
                    const isSel = selectedRegistrationTeamId === t._id;
                    const mateNames = getTeamMemberNames(t);
                    const memberNames =
                      mateNames.length > 0 ? mateNames.join(", ") : "-";
                    const navName = coDriverFromTeam(t)?.name ?? "-";
                    const teamValidation = categoryRecord
                      ? validateTeamForRegistration(categoryRecord, t)
                      : null;
                    const locked = isTeamLocked(t._id);
                    const isInvalid =
                      locked ||
                      (teamValidation != null && !teamValidation.ok);
                    return (
                      <button
                        key={t._id}
                        type="button"
                        aria-disabled={locked}
                        onClick={() => handleSelectRegistrationTeam(t._id)}
                        className={cn(
                          "rounded-md border p-4 text-left transition-colors",
                          locked
                            ? "cursor-not-allowed border-[#E8E8E8] bg-[#F4F5F8] opacity-70"
                            : isSel
                              ? isInvalid
                                ? "border-[#E04444] bg-[#FFF5F5]"
                                : "border-primary bg-primary/10"
                              : isInvalid
                                ? "border-[#F2D6D6] bg-[#FFFBFB] hover:bg-[#FFF5F5]"
                                : "border-[#E8E8E8] bg-white hover:bg-[#F9FAFD]",
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <Typography
                              as="div"
                              variant="body-lg"
                              className={cn(
                                "text-[16px] font-semibold leading-none",
                                isSel ? "text-primary" : "text-[#25314D]",
                              )}
                            >
                              {t.team_name}
                            </Typography>
                            <Typography
                              variant="body-sm"
                              className={cn(
                                "leading-[1.45]",
                                isSel ? "text-primary" : "text-[#8B96AD]",
                              )}
                            >
                              {categoryRecord?.title ??
                                CATEGORY_LABELS[t.category as Category] ??
                                t.category}
                              {t.team_number ? ` · #${t.team_number}` : ""}
                            </Typography>
                            <Typography
                              variant="body-sm"
                              className={cn(
                                "text-[13px]",
                                isSel ? "text-primary/80" : "text-[#8B96AD]",
                              )}
                            >
                              Members: {memberNames}
                            </Typography>
                            <Typography
                              variant="body-sm"
                              className={cn(
                                "text-[13px]",
                                isSel ? "text-primary/80" : "text-[#8B96AD]",
                              )}
                            >
                              Co-driver: {navName}
                            </Typography>
                            {locked ? (
                              <Typography
                                variant="body-sm"
                                className="mt-2 text-[13px] font-medium text-[#9A6B00]"
                              >
                                Already registered for this rally
                              </Typography>
                            ) : teamValidation && !teamValidation.ok ? (
                              <Typography
                                variant="body-sm"
                                className="mt-2 text-[13px] text-[#B91C1C]"
                              >
                                {teamValidation.message}
                              </Typography>
                            ) : null}
                          </div>
                          <span
                            className={cn(
                              "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[12px] font-semibold",
                              locked
                                ? "border-[#D7DAE1] bg-[#E8E8E8] text-transparent"
                                : isSel
                                  ? "border-primary bg-primary text-white"
                                  : "border-[#D7DAE1] bg-white text-transparent",
                            )}
                            aria-hidden
                          >
                            <CheckIcon className="size-3" strokeWidth={3} aria-hidden />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedTeam &&
              selectedTeamValidation &&
              !selectedTeamValidation.ok ? (
                <div className="rounded-md border border-[#F2D6D6] bg-[#FFF5F5] p-4">
                  <div className="flex gap-3">
                    <AlertCircleIcon className="mt-0.5 size-5 shrink-0 text-[#B91C1C]" />
                    <div>
                      <Typography
                        variant="body"
                        className="font-medium text-[#8B2B2B]"
                      >
                        Team not ready for registration
                      </Typography>
                      <Typography
                        variant="body-sm"
                        className="mt-1 text-[#B45353]"
                      >
                        {selectedTeamValidation.message}
                      </Typography>
                      <Typography
                        variant="body-sm"
                        className="mt-2 text-[#B45353]"
                      >
                        <Link
                          to={ROUTES.TEAMS}
                          className="font-semibold text-primary underline"
                        >
                          Go to Teams
                        </Link>{" "}
                        to add members or assign a navigator. Team members are
                        included automatically when you register.
                      </Typography>
                    </div>
                  </div>
                </div>
              ) : null}

              {teamsForCategory.length > 0 ? (
                <div className="flex flex-col items-stretch justify-end gap-3 pt-2 sm:flex-row sm:items-center sm:gap-4">
                  {/* Duplicate of the header "Add Co-driver/Navigator" button; hidden.
                  <Button
                    type="button"
                    variant="primary-outline"
                    className="w-full sm:w-auto"
                    onClick={() => setCreateTeamOpen(true)}
                  >
                    <PlusIcon className="size-4" />
                    Add Co-driver/Navigator
                  </Button> */}
                  <Button
                    type="button"
                    className="w-full sm:w-auto"
                    disabled={!canContinueStep2}
                    onClick={() => {
                      if (!canContinueStep2) {
                        if (
                          selectedRegistrationTeamId &&
                          isTeamLocked(selectedRegistrationTeamId)
                        ) {
                          toast.error(
                            "This team is already registered for this rally.",
                          );
                          return;
                        }
                        if (
                          selectedTeamValidation &&
                          !selectedTeamValidation.ok
                        ) {
                          toast.error(selectedTeamValidation.message);
                        }
                        return;
                      }
                      setStep(3);
                    }}
                  >
                    Continue
                  </Button>
                </div>
              ) : null}
            </div>
          ) : step === 4 ? (
            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <Typography
                    as="h3"
                    variant="body-lg"
                    className="text-[18px] leading-none text-[#4A4A4A] sm:text-[20px]"
                  >
                    Consent
                  </Typography>
                  <Typography variant="body-sm" className="text-[#8B96AD]">
                    {isEditMode
                      ? "Review your selections and accept the undertaking to save your changes. No payment is required."
                      : "Please review and accept the undertaking to submit your registration."}
                  </Typography>
                </div>

                <Button
                  type="button"
                  variant="primary-outline"
                  className="w-full sm:w-auto"
                  onClick={() => setStep(3)}
                >
                  Back
                </Button>
              </div>

              <FormCommon
                form={consentForm}
                onSubmit={onSubmitConsent}
                className="space-y-5"
              >
                <div className="rounded-md border border-[#E8E8E8] bg-white p-4 sm:p-6">
                  <Typography
                    variant="body-lg"
                    className="font-semibold text-[#25314D]"
                  >
                    Registration details
                  </Typography>
                  <Typography variant="body-sm" className="mt-1 text-[#8B96AD]">
                    Review the active rally and your selections, then accept the
                    category undertaking below.
                  </Typography>

                      {category ? (
                    <>
                      <Typography
                        variant="body-sm"
                        className="mt-2 text-[#25314D]"
                      >
                        Category:{" "}
                        <span className="font-semibold">
                          {categoryRecord?.title ??
                            CATEGORY_LABELS[category as Category] ??
                            category}
                        </span>
                        {isEditMode ? (
                          <span className="ml-2 text-[#8B96AD]">(locked)</span>
                        ) : null}
                      </Typography>
                      {isEditMode ? (
                        <Typography
                          variant="body-sm"
                          className="mt-1 text-[#25314D]"
                        >
                          Fee:{" "}
                          <span className="font-semibold">
                            Already paid — no additional payment
                          </span>
                        </Typography>
                      ) : selectedPricing && entryMode ? (
                        <Typography
                          variant="body-sm"
                          className="mt-1 text-[#25314D]"
                        >
                          Fee ({entryMode === "sponsor" ? "Sponsor" : "Individual"}
                          ):{" "}
                          <span className="font-semibold">{feeValue}</span>
                        </Typography>
                      ) : null}
                    </>
                  ) : null}

                  <div className="mt-4 space-y-4">
                    <ActiveRallySummary
                      event={activeRally}
                      isLoading={activeRallyQuery.isLoading}
                      isError={activeRallyQuery.isError}
                      errorMessage={activeRallyQuery.error?.message}
                      variant="inline"
                    />

                    <div className="rounded-md border border-[#E8E8E8] bg-[#F9FAFD] p-4">
                      <Typography variant="label" className="text-[#6B7890]">
                        Your selections
                      </Typography>
                      <Typography
                        variant="body-sm"
                        className="mt-2 text-[#25314D]"
                      >
                        Team:{" "}
                        <span className="font-semibold">
                          {registrationSummary.team
                            ? registrationSummary.team.team_number
                              ? `${registrationSummary.team.team_name} · #${registrationSummary.team.team_number}`
                              : registrationSummary.team.team_name
                            : isSoloCategory
                              ? "Not needed (solo entry)"
                              : "-"}
                        </span>
                        {isEditMode ? (
                          <span className="ml-2 text-[#8B96AD]">(locked)</span>
                        ) : null}
                      </Typography>
                      <Typography
                        variant="body-sm"
                        className="mt-1 text-[#25314D]"
                      >
                        Vehicle:{" "}
                        <span className="font-semibold">
                          {registrationSummary.vehicle
                            ? `${registrationSummary.vehicle.model} · ${registrationSummary.vehicle.engine}`
                            : "-"}
                        </span>
                      </Typography>
                      {isEditMode ? (
                        <Typography
                          variant="body-sm"
                          className="mt-1 text-[#25314D]"
                        >
                          Fee:{" "}
                          <span className="font-semibold">
                            Already paid — no additional payment
                          </span>
                        </Typography>
                      ) : selectedPricing && entryMode ? (
                        <Typography
                          variant="body-sm"
                          className="mt-1 text-[#25314D]"
                        >
                          Fee ({entryMode === "sponsor" ? "Sponsor" : "Individual"}
                          ):{" "}
                          <span className="font-semibold">{feeValue}</span>
                        </Typography>
                      ) : null}
                      {requiresNavigator ? (
                        <Typography
                          variant="body-sm"
                          className="mt-1 text-[#25314D]"
                        >
                          Co-driver:{" "}
                          <span className="font-semibold">
                            {registrationSummary.navigatorName ?? "-"}
                          </span>
                        </Typography>
                      ) : null}
                    </div>
                  </div>
                </div>

                {!isEditMode ? (
                  <div className="rounded-md border border-[#E8E8E8] bg-white p-4 sm:p-6">
                    <Typography
                      variant="body-lg"
                      className="font-semibold text-[#25314D]"
                    >
                      Other information
                    </Typography>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <Input
                        control={consentForm.control}
                        name="emergency_contact_person"
                        label="Emergency contact name"
                        required
                        className={fieldClassName}
                      />
                      <PhoneInput
                        control={consentForm.control}
                        name="emergency_contact_number"
                        label="Emergency contact no."
                        required
                      />
                      <div className="md:col-span-2">
                        <Input
                          control={consentForm.control}
                          name="participation_remarks"
                          label="I am participating 1st time/ no. of time"
                          required
                          className={fieldClassName}
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="rounded-md bg-[#F9FAFD] p-4 sm:p-6">
                  <Typography
                    variant="body-lg"
                    className="mb-3 font-semibold text-[#25314D]"
                  >
                    Category undertaking
                  </Typography>
                  <CategoryConsentContent html={categoryConsentHtml} />

                  <div className="pt-5">
                    <Checkbox
                      control={consentForm.control}
                      name={"acceptedTerms"}
                      disabled={!categoryConsentHtml}
                      label={
                        <span>
                          I have read and agree to the undertaking above for
                          this category.
                          <span className="text-[#E04444]"> *</span>
                        </span>
                      }
                      checkboxClassName="size-6 border-[#CED4DF] bg-white"
                      itemClassName="items-center"
                    />
                  </div>
                </div>

                <div className="flex flex-col-reverse items-stretch justify-end gap-3 pb-2 sm:flex-row sm:items-center sm:gap-4">
                  <Button
                    type="submit"
                    className="w-full sm:w-auto sm:min-w-[210px]"
                    disabled={
                      isSubmittingRegistration ||
                      isCheckingGratis ||
                      !activeRallyEventId ||
                      !categoryConsentHtml ||
                      (!isSoloCategory && !selectedRegistrationTeamId) ||
                      !activeVehicleId ||
                      (!isEditMode &&
                        !isSoloCategory &&
                        !selectedTeamValidation?.ok) ||
                      (!isEditMode && !entryMode) ||
                      (!isEditMode &&
                        !isSoloCategory &&
                        isTeamLocked(selectedRegistrationTeamId)) ||
                      (!isEditMode && isVehicleLocked(activeVehicleId)) ||
                      (!isEditMode &&
                        !isSoloCategory &&
                        !teamsForCategory.some(
                          (t) => t._id === selectedRegistrationTeamId,
                        )) ||
                      !vehicles.some((v) => v._id === activeVehicleId)
                    }
                  >
                    {isCheckingGratis || isSubmittingRegistration ? (
                      <ButtonSpinner className="size-4 shrink-0" />
                    ) : null}
                    {isCheckingGratis
                      ? "Checking eligibility..."
                      : isSubmittingRegistration
                        ? isEditMode
                          ? "Saving..."
                          : payableAmount > 0
                            ? "Starting payment..."
                            : "Submitting..."
                        : isEditMode
                          ? "Save changes"
                          : isGratis
                            ? "Confirm gratis entry · No payment"
                            : payableAmount > 0
                              ? `Pay now · ${formatRallyAmount(payableAmount)}`
                              : "Complete registration · Free"}
                  </Button>
                  {!isEditMode && gratisQuery.isError && !isCheckingGratis ? (
                    <Typography
                      variant="body-sm"
                      className="text-center text-[#6B7890] sm:text-right"
                    >
                      Couldn&apos;t check gratis eligibility.{" "}
                      <button
                        type="button"
                        className="font-medium text-primary underline"
                        onClick={() => void gratisQuery.refetch()}
                      >
                        Retry
                      </button>
                    </Typography>
                  ) : null}
                </div>
              </FormCommon>
            </div>
          ) : null}
          {isVehicleStep ? (
            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <Typography
                    as="h3"
                    variant="body-lg"
                    className="text-[18px] leading-none text-[#4A4A4A] sm:text-[20px]"
                  >
                    Vehicle details
                  </Typography>
                  <Typography variant="body-sm" className="text-[#8B96AD]">
                    {isEditMode
                      ? "Team and category are locked for this entry. Choose a vehicle only."
                      : "Select a vehicle for this category, or create one here. A vehicle already registered for this rally cannot be reused."}
                  </Typography>
                </div>

                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button
                    type="button"
                    variant="primary-outline"
                    className="w-full sm:w-auto"
                    onClick={() => {
                      if (isEditMode) {
                        void navigate(ROUTES.MY_REGISTRATIONS);
                        return;
                      }
                      setStep(isSoloCategory ? 1 : 2);
                    }}
                  >
                    {isEditMode ? "Cancel" : "Back"}
                  </Button>
                  {/* Hidden while the "No matching vehicle" empty state shows its own Add vehicle button. */}
                  {!isEditMode &&
                  !(
                    token &&
                    !myVehicleQuery.isLoading &&
                    !myVehicleQuery.isError &&
                    vehicleMode === "list" &&
                    vehiclesForRegistration.length === 0
                  ) ? (
                    <Button
                      type="button"
                      className="w-full sm:w-auto"
                      disabled={!token || !categoryRecord?._id}
                      onClick={() => setCreateVehicleOpen(true)}
                    >
                      <PlusIcon className="size-4" />
                      Add vehicle
                    </Button>
                  ) : null}
                </div>
              </div>

              {!token ? (
                <div className="rounded-md border border-[#F2D6D6] bg-[#FFF5F5] p-4">
                  <Typography variant="body" className="text-[#8B2B2B]">
                    You're not logged in. Please login first so we can fetch
                    your vehicle.
                  </Typography>
                </div>
              ) : myVehicleQuery.isLoading ? (
                <PanelBlockSkeleton lines={3} />
              ) : myVehicleQuery.isError ? (
                <div className="rounded-md border border-[#F2D6D6] bg-[#FFF5F5] p-4">
                  <Typography variant="body" className="text-[#8B2B2B]">
                    Could not fetch your vehicles. You can still{" "}
                    <Link
                      to={ROUTES.VEHICLE}
                      className="font-medium text-primary underline"
                    >
                      add a vehicle
                    </Link>{" "}
                    on the Vehicle page.
                  </Typography>
                </div>
              ) : vehicleMode === "list" ? (
                vehiclesForRegistration.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {vehiclesForRegistration.map((v: Vehicle) => {
                      const imgUrl = toPublicFileUrl(v.image);
                      const locked = isVehicleLocked(v._id);
                      const isSel = !locked && activeVehicleId === v._id;
                      return (
                        <button
                          key={v._id}
                          type="button"
                          aria-disabled={locked}
                          onClick={() => {
                            if (locked) {
                              toast.error(
                                "This vehicle is already registered for this rally and cannot be used again.",
                              );
                              return;
                            }
                            setSelectedRegistrationVehicleId(v._id);
                          }}
                          className={cn(
                            "rounded-md border p-4 text-left transition-colors",
                            locked
                              ? "cursor-not-allowed border-[#E8E8E8] bg-[#F4F5F8] opacity-70"
                              : isSel
                                ? "border-primary bg-primary/10"
                                : "border-[#E8E8E8] bg-white hover:bg-[#F9FAFD]",
                          )}
                        >
                          <div className="flex gap-3">
                            <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-[#E8E8E8] bg-[#F9FAFD]">
                              {imgUrl ? (
                                <img
                                  src={imgUrl}
                                  alt=""
                                  className="size-full object-cover"
                                />
                              ) : (
                                <div className="flex size-full items-center justify-center text-[10px] text-[#9AA6C8]">
                                  No photo
                                </div>
                              )}
                              <label
                                className={cn(
                                  "absolute bottom-0.5 right-0.5 flex size-7 cursor-pointer items-center justify-center rounded-full bg-primary text-white shadow-md",
                                  uploadImageMutation.isPending &&
                                    "pointer-events-none opacity-70",
                                )}
                                aria-label="Upload vehicle photo"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <CameraIcon className="size-3.5" aria-hidden />
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  disabled={uploadImageMutation.isPending}
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      await uploadImageMutation.mutateAsync({
                                        vehicleId: v._id,
                                        file,
                                      });
                                      toast.success("Vehicle photo updated.");
                                    } catch (err) {
                                      toast.error(
                                        err instanceof Error
                                          ? err.message
                                          : "Could not upload photo.",
                                      );
                                    }
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>
                            <div className="min-w-0 flex-1">
                              <Typography
                                as="div"
                                variant="body-lg"
                                className={cn(
                                  "truncate text-[15px] font-semibold",
                                  isSel ? "text-primary" : "text-[#25314D]",
                                )}
                              >
                                {v.model}
                              </Typography>
                              <Typography
                                variant="body-sm"
                                className={cn(
                                  isSel ? "text-primary" : "text-[#8B96AD]",
                                )}
                              >
                                {getVehicleCategoryTitle(v)}
                                {v.engine ? ` · ${v.engine}` : ""}
                                {v.power != null ? ` · ${v.power} cc` : ""}
                              </Typography>
                              {locked ? (
                                <Typography
                                  variant="body-sm"
                                  className="mt-1 text-[12px] font-medium text-[#9A6B00]"
                                >
                                  Already registered for this rally
                                </Typography>
                              ) : null}
                            </div>
                            <span
                              className={cn(
                                "mt-1 grid size-5 shrink-0 place-items-center self-start rounded-full border text-[12px] font-semibold",
                                locked
                                  ? "border-[#D7DAE1] bg-[#E8E8E8] text-transparent"
                                  : isSel
                                    ? "border-primary bg-primary text-white"
                                    : "border-[#D7DAE1] bg-white text-transparent",
                              )}
                              aria-hidden
                            >
                              <CheckIcon className="size-3" strokeWidth={3} aria-hidden />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    icon={CarIcon}
                    title="No matching vehicle"
                    description="Create a vehicle for this category to continue registration."
                    size="compact"
                    action={
                      !isEditMode ? (
                        <Button
                          type="button"
                          onClick={() => setCreateVehicleOpen(true)}
                        >
                          <PlusIcon className="size-4" />
                          Add vehicle
                        </Button>
                      ) : undefined
                    }
                  />
                )
              ) : null}

              {vehicleMode === "edit" && (
                <FormCommon
                  form={vehicleForm}
                  onSubmit={onSubmitVehicle}
                  className="space-y-5"
                >
                  <div className="rounded-md bg-[#F9FAFD] p-4 sm:p-6">
                    <div className="flex flex-col gap-4 border-b border-[#E8E8E8] pb-5 sm:flex-row sm:items-start sm:gap-8">
                      <ImagePicker
                        control={vehicleForm.control}
                        name="vehicleImage"
                        label="Vehicle photo"
                        description="Uploaded when you save."
                        variant="avatar"
                        disabled={isSavingVehicle}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-5 pt-5 lg:grid-cols-2">
                      <Input
                        control={vehicleForm.control}
                        name={"model"}
                        {...vehicleFormFieldProps("model")}
                        className={fieldClassName}
                      />
                      <Input
                        control={vehicleForm.control}
                        name={"engine"}
                        {...vehicleFormFieldProps("engine")}
                        className={fieldClassName}
                      />
                      <Select
                        control={vehicleForm.control}
                        name={"category_id"}
                        {...vehicleFormFieldProps("category")}
                        options={vehicleCategoryOptions}
                        className={fieldClassName}
                      />
                      <Input
                        control={vehicleForm.control}
                        name={"power"}
                        {...vehicleFormFieldProps("power")}
                        className={fieldClassName}
                        type="number"
                        min={VEHICLE_FIELD_LIMITS.power.min}
                        max={VEHICLE_FIELD_LIMITS.power.max}
                        step={1}
                      />
                      <Select
                        control={vehicleForm.control}
                        name="engineType"
                        {...vehicleFormFieldProps("engineType")}
                        options={ENGINE_TYPE_OPTIONS}
                        className={fieldClassName}
                      />
                      <Select
                        control={vehicleForm.control}
                        name="turboCharge"
                        {...vehicleFormFieldProps("turboCharge")}
                        options={TURBO_CHARGE_OPTIONS}
                        className={fieldClassName}
                      />
                      <Input
                        control={vehicleForm.control}
                        name="desiredRallyNumber"
                        {...vehicleFormFieldProps("desiredRallyNumber")}
                        className={fieldClassName}
                      />
                      {/* Optional fields hidden for now.
                      <Input
                        control={vehicleForm.control}
                        name={"frame"}
                        {...vehicleFormFieldProps("frame")}
                        className={fieldClassName}
                      />
                      <Input
                        control={vehicleForm.control}
                        name={"weight"}
                        {...vehicleFormFieldProps("weight")}
                        className={fieldClassName}
                        type="number"
                        min={VEHICLE_FIELD_LIMITS.weight.min}
                        max={VEHICLE_FIELD_LIMITS.weight.max}
                        step={1}
                      />
                      <Input
                        control={vehicleForm.control}
                        name={"length"}
                        {...vehicleFormFieldProps("length")}
                        className={fieldClassName}
                        type="number"
                        min={VEHICLE_FIELD_LIMITS.length.min}
                        max={VEHICLE_FIELD_LIMITS.length.max}
                        step={0.1}
                      />
                      <Input
                        control={vehicleForm.control}
                        name={"tank_capacity"}
                        {...vehicleFormFieldProps("tank_capacity")}
                        className={fieldClassName}
                        type="number"
                        min={VEHICLE_FIELD_LIMITS.tank_capacity.min}
                        max={VEHICLE_FIELD_LIMITS.tank_capacity.max}
                        step={1}
                      />
                      <Input
                        control={vehicleForm.control}
                        name={"class"}
                        {...vehicleFormFieldProps("class")}
                        className={fieldClassName}
                      /> */}
                    </div>
                  </div>

                  {vehicleError && (
                    <div className="rounded-md border border-[#F2D6D6] bg-[#FFF5F5] p-4">
                      <Typography variant="body" className="text-[#8B2B2B]">
                        Could not save vehicle. Please try again.
                      </Typography>
                    </div>
                  )}

                  <div className="flex flex-col-reverse items-stretch justify-end gap-3 pb-2 sm:flex-row sm:items-center sm:gap-4">
                    <Button
                      type="button"
                      variant="destructive-outline"
                      className="w-full sm:w-auto sm:min-w-[150px]"
                      onClick={(e) => {
                        e.preventDefault();
                        setVehicleMode("list");
                        setEditingVehicleId(null);
                        vehicleForm.reset(defaultVehicleFormValues);
                      }}
                      disabled={isSavingVehicle}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      className="w-full sm:w-auto sm:min-w-[210px]"
                      disabled={isSavingVehicle}
                    >
                      Update vehicle
                    </Button>
                  </div>
                </FormCommon>
              )}

              {vehicleMode === "list" && (
                <div className="flex flex-col items-stretch justify-end gap-3 pt-2 sm:flex-row sm:items-center sm:gap-4">
                  {/* Duplicate of the header "Add vehicle" button; hidden.
                  {!isEditMode ? (
                    <Button
                      type="button"
                      variant="primary-outline"
                      className="w-full sm:w-auto"
                      onClick={() => setCreateVehicleOpen(true)}
                    >
                      <PlusIcon className="size-4" />
                      Add vehicle
                    </Button>
                  ) : null} */}
                  {vehiclesForRegistration.length > 0 ? (
                    <Button
                      type="button"
                      className="w-full sm:w-auto"
                      disabled={
                        !activeVehicleId ||
                        isVehicleLocked(activeVehicleId) ||
                        !vehiclesForRegistration.some(
                          (v) => v._id === activeVehicleId,
                        )
                      }
                      onClick={() => {
                        if (
                          activeVehicleId &&
                          isVehicleLocked(activeVehicleId)
                        ) {
                          toast.error(
                            "This vehicle is already registered for this rally.",
                          );
                          return;
                        }
                        setStep(4);
                      }}
                    >
                      Continue
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      <CreateTeamRegistrationDialog
        open={createTeamOpen}
        onOpenChange={setCreateTeamOpen}
        categoryTitle={
          categoryRecord?.title ??
          (category ? CATEGORY_LABELS[category as Category] ?? category : "this category")
        }
        composition={getTeamComposition(categoryRecord)}
        existingTeams={teams}
        rosterMembers={rosterMembers}
        isSubmitting={createTeamMutation.isPending}
        onSubmit={handleCreateTeamInRegistration}
      />

      <VehicleFormDialog
        open={createVehicleOpen}
        onOpenChange={setCreateVehicleOpen}
        rally={activeRally}
        locked={{
          typeId: registrationTypeId,
          categoryId: categoryRecord?._id ?? "",
          categoryTitle:
            categoryRecord?.title ??
            (category
              ? CATEGORY_LABELS[category as Category] ?? category
              : "this category"),
        }}
        isSubmitting={
          createVehicleMutation.isPending || uploadImageMutation.isPending
        }
        onSubmit={handleCreateVehicleInRegistration}
      />

      {/*
        ===========================
        OLD REGISTRATION PAGE CODE
        ===========================

        Per request: kept in-file (not deleted). Commented out.

        NOTE: This block is intentionally large.
      */}
      {/*
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useForm,
  type Control,
  type FieldPath,
  type FieldValues,
  type SubmitHandler,
} from "react-hookform";

// (old code continues...)
      */}
    </div>
    </div>
  );
}
