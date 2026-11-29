import { emptyProfile, type Profile } from "../../src/profiles/schema.js";
export function fictionalProfile(): Profile {
  const p = emptyProfile();
  p.profileName = "Alex Example";
  p.personal = {
    firstName: "Alex",
    lastName: "Example",
    email: "alex@example.com",
    phone: "555-010-0100",
    username: null,
  };
  p.address.city = "Exampleville";
  p.address.country = "US";
  p.employmentHistory = [
    {
      employer: "Fictional Labs",
      title: "Developer",
      startDate: "2022-01",
      endDate: "2023-01",
      current: null,
      description: "Fictional work",
    },
    {
      employer: "Example Inc",
      title: "Tester",
      startDate: "2020-01",
      endDate: "2021-01",
      current: null,
      description: "Fictional testing",
    },
  ];
  p.education = [
    {
      school: "Example University",
      degree: "BS",
      field: "Computing",
      startDate: "2016-01",
      endDate: "2020-01",
    },
    {
      school: "Fictional College",
      degree: "Certificate",
      field: "Testing",
      startDate: "2021-01",
      endDate: "2022-01",
    },
  ];
  return p;
}
