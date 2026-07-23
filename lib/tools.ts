import { tool } from "langchain";
import * as z from "zod";

const dentists = [
  {
    dentistId: "DENTIST-001",
    name: "Dr. Sara Ahmed",
    specialty: "General Dentistry",
    qualifications: ["BDS", "RDS"],
    experienceYears: 8,
    services: [
      "General dental check-up",
      "Teeth cleaning and scaling",
      "Dental fillings",
      "Dental crowns and bridges",
    ],
    workingDays: ["Monday", "Tuesday", "Wednesday", "Friday"],
  },
  {
    dentistId: "DENTIST-002",
    name: "Dr. Hamza Khan",
    specialty: "Orthodontics",
    qualifications: ["BDS", "FCPS Orthodontics"],
    experienceYears: 10,
    services: ["Braces", "Clear aligners", "Orthodontic consultation"],
    workingDays: ["Tuesday", "Wednesday", "Thursday", "Saturday"],
  },
  {
    dentistId: "DENTIST-003",
    name: "Dr. Ayesha Malik",
    specialty: "Endodontics",
    qualifications: ["BDS", "FCPS Operative Dentistry"],
    experienceYears: 9,
    services: ["Root canal treatment", "Dental fillings", "Dental crowns"],
    workingDays: ["Monday", "Thursday", "Friday", "Saturday"],
  },
];

export const getCurrentDateTool = tool(
  () => ({
    date: new Date().toISOString(),
    timezone: "Asia/Karachi",
  }),
  {
    name: "GetCurrentDate",
    description: "Get the current date and time in Pakistan.",
    schema: z.object({}),
  },
);

export const getClinicInformationTool = tool(
  () => ({
    name: "Dentonics",
    city: "Islamabad",
    country: "Pakistan",
    address: "F-8 Markaz, Islamabad, Pakistan",
    phone: "+92 51 000 0000",
    email: "support@dentonics.example",
    openingHours: {
      mondayToFriday: "09:00 AM–08:00 PM",
      saturday: "10:00 AM–06:00 PM",
      sunday: "Closed",
    },
  }),
  {
    name: "GetClinicInformation",
    description:
      "Get Dentonics clinic information, including its address, contact details, and opening hours.",
    schema: z.object({}),
  },
);

export const getDentalServicesTool = tool(
  () => ({
    services: [
      "General dental check-up",
      "Teeth cleaning and scaling",
      "Root canal treatment",
      "Braces and clear aligners",
      "Teeth whitening",
      "Dental fillings",
      "Dental crowns and bridges",
      "Tooth extraction",
      "Dental implants",
      "Children's dentistry",
    ],
  }),
  {
    name: "GetDentalServices",
    description: "Get the dental services offered by Dentonics.",
    schema: z.object({}),
  },
);

export const getDentistsDetailsTool = tool(
  ({ dentistId, specialty }) => {
    let results = dentists;

    if (dentistId) {
      results = results.filter((dentist) => dentist.dentistId === dentistId);
    }

    if (specialty) {
      results = results.filter((dentist) =>
        dentist.specialty.toLowerCase().includes(specialty.toLowerCase()),
      );
    }

    return {
      success: results.length > 0,
      dentists: results,
      message:
        results.length > 0
          ? `${results.length} dentist(s) found.`
          : "No dentist matched the selected criteria.",
    };
  },
  {
    name: "GetDentistsDetails",
    description:
      "Get Dentonics dentists, their specialties, qualifications, services, and working days. Use this before booking when the patient wants to select a dentist.",
    schema: z.object({
      dentistId: z
        .string()
        .optional()
        .describe("A specific dentist ID, if provided by the patient."),

      specialty: z
        .string()
        .optional()
        .describe(
          "The required specialty, such as Orthodontics or Endodontics.",
        ),
    }),
  },
);

export const bookAppointmentTool = tool(
  ({
    patientName,
    phoneNumber,
    appointmentDate,
    appointmentTime,
    service,
    dentistPreference,
    reason,
  }) => {
    const selectedDentist =
      dentistPreference === "any_available"
        ? null
        : dentists.find((dentist) => dentist.dentistId === dentistPreference);

    if (dentistPreference !== "any_available" && !selectedDentist) {
      return {
        success: false,
        message:
          "The selected dentist could not be found. Please retrieve the dentist list and choose a valid dentist ID.",
      };
    }

    const appointmentId = `DENT-${Date.now()}`;

    return {
      success: true,
      appointmentId,
      status: "confirmed",
      message:
        dentistPreference === "any_available"
          ? `Appointment confirmed for ${patientName} with any available dentist on ${appointmentDate} at ${appointmentTime}.`
          : `Appointment confirmed for ${patientName} with ${selectedDentist?.name} on ${appointmentDate} at ${appointmentTime}.`,
      appointment: {
        patientName,
        phoneNumber,
        appointmentDate,
        appointmentTime,
        service,
        dentistPreference,
        dentist: selectedDentist
          ? {
              dentistId: selectedDentist.dentistId,
              name: selectedDentist.name,
              specialty: selectedDentist.specialty,
            }
          : {
              dentistId: null,
              name: "Any available dentist",
              specialty: null,
            },
        reason,
        clinic: "Dentonics",
        city: "Islamabad",
      },
    };
  },
  {
    name: "BookAppointment",
    description:
      "Book a Dentonics dental appointment with a specific dentist or any available dentist. Use only after the patient confirms all details.",
    schema: z.object({
      patientName: z.string().min(2).describe("The patient's full name."),

      phoneNumber: z.string().min(7).describe("The patient's contact number."),

      appointmentDate: z.iso
        .date()
        .describe("Appointment date in YYYY-MM-DD format."),

      appointmentTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must use HH:mm format.")
        .describe("Appointment time in 24-hour HH:mm format."),

      service: z.string().min(2).describe("The requested dental service."),

      dentistPreference: z
        .string()
        .min(1)
        .describe(
          'Use a dentist ID returned by GetDentistsDetails, or use "any_available" when the patient has no preference.',
        ),

      reason: z
        .string()
        .max(500)
        .optional()
        .describe(
          "A brief reason for the appointment without making a diagnosis.",
        ),
    }),
  },
);

export const createSupportRequestTool = tool(
  ({ patientName, phoneNumber, category, message }) => ({
    success: true,
    requestId: `SUPPORT-${Date.now()}`,
    status: "submitted",
    message: "Your request has been submitted to the Dentonics team.",
    request: {
      patientName,
      phoneNumber,
      category,
      message,
      submittedAt: new Date().toISOString(),
    },
  }),
  {
    name: "CreateSupportRequest",
    description:
      "Submit a Dentonics support request for a complaint, billing question, feedback, or callback.",
    schema: z.object({
      patientName: z.string().min(2),
      phoneNumber: z.string().min(7),
      category: z.enum([
        "general_support",
        "billing",
        "complaint",
        "feedback",
        "callback_request",
      ]),
      message: z.string().min(5).max(1000),
    }),
  },
);

export const tools = [
  getCurrentDateTool,
  getClinicInformationTool,
  getDentalServicesTool,
  getDentistsDetailsTool,
  bookAppointmentTool,
  createSupportRequestTool,
];
