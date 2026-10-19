import type {
  ContactorState,
  MotorState,
} from "@/types/motor";

export interface MotorValidationResult {
  valid: boolean;
  message: string | null;
}

export function validateMotorContactors(
  motorState: MotorState,
  contactors: ContactorState
): MotorValidationResult {
  const { main, star, delta } = contactors;

  if (star && delta) {
    return {
      valid: false,
      message:
        "Danger: Star and Delta contactors are active simultaneously.",
    };
  }

  if ((star || delta) && !main) {
    return {
      valid: false,
      message:
        "Invalid contactor state: Main contactor is inactive.",
    };
  }

  if (
    motorState === "RUNNING_DELTA" &&
    (!main || star || !delta)
  ) {
    return {
      valid: false,
      message:
        "Motor state does not match Delta contactor configuration.",
    };
  }

  if (
    motorState === "STARTING_STAR" &&
    (!main || !star || delta)
  ) {
    return {
      valid: false,
      message:
        "Motor state does not match Star contactor configuration.",
    };
  }

  if (
    motorState === "OFF" &&
    (main || star || delta)
  ) {
    return {
      valid: false,
      message:
        "Motor is marked OFF but contactors are active.",
    };
  }

  return {
    valid: true,
    message: null,
  };
}