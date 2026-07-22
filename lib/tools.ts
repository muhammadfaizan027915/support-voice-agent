import { tool } from "langchain";
import * as z from "zod";

export const getCurrentDateTool = tool(
  () => {
    return {
      date: new Date().toISOString(),
    };
  },
  {
    name: "GetCurrentDateTool",
    description: "Get the current date and time.",
    schema: z.object({}),
  },
);

export const getUserProfileTool = tool(
  () => {
    return {
      name: "Jhon Doe",
      age: 23,
    };
  },
  {
    name: "GetUserProfile",
    description: "Get the current user's profile.",
    schema: z.object({}),
  },
);

export const bookConsultationCallTool = tool(
  ({ bookingDate }) => {
    const date = new Date(`${bookingDate}T00:00:00`);

    return {
      message: `Booked consultation for date: ${date.toDateString()}`,
    };
  },
  {
    name: "BookConsultationTool",
    description: "Book a consultation call for a specific calendar date.",
    schema: z.object({
      bookingDate: z.iso
        .date()
        .describe(
          "Consultation date in YYYY-MM-DD format, for example 2026-07-23.",
        ),
    }),
  },
);

export const tools = [
  getCurrentDateTool,
  getUserProfileTool,
  bookConsultationCallTool,
];
