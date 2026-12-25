import { describe, expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { prisma } = useTestApi();
const email = "contact@example.com";

const createUser = (name: string) =>
  prisma.user.create({ data: { name, email: `${name}@example.com`, passwordHash: "x" } });
const addRecipient = (userId: string) => prisma.recipient.create({ data: { userId, name: "Contact", email } });

describe("database rules", () => {
  it("allows the same contact for two users, but not twice for one", async () => {
    const [ann, bob] = [await createUser("ann"), await createUser("bob")];
    await addRecipient(ann.id);
    await addRecipient(bob.id);
    await expect(addRecipient(ann.id)).rejects.toMatchObject({ code: "P2002" });
  });

  it("allows one delivery per recipient per campaign and keeps it when the recipient is removed", async () => {
    const { id: userId } = await createUser("ann");
    const recipient = await addRecipient(userId);
    const campaign = await prisma.campaign.create({
      data: {
        userId, name: "n", subject: "s", body: "b",
        recipients: { create: { recipientId: recipient.id } },
      },
    });
    const data = { campaignId: campaign.id, recipientId: recipient.id, email };
    const delivery = await prisma.emailDelivery.create({ data });
    await expect(prisma.emailDelivery.create({ data })).rejects.toMatchObject({ code: "P2002" });

    await prisma.recipient.delete({ where: { id: recipient.id } });
    expect(await prisma.campaignRecipient.count()).toBe(0);
    expect(await prisma.emailDelivery.findUnique({ where: { id: delivery.id } })).toMatchObject({
      recipientId: null,
      email,
      status: "PENDING",
    });
  });
});
