/**
 * The types of the access subgraph, as `ph` descriptors.
 */
import { ph } from "document-model";

export const AccessGrant = ph.object("AccessGrant", {
  fields: {
    documentId: ph.ID({ required: true }),
    documentTitle: ph.String(),
    documentType: ph.String(),
    userAddress: ph.String({ required: true }),
    permission: ph.String({ required: true }),
    grantedBy: ph.String(),
  },
});

export const AccessProtection = ph.object("AccessProtection", {
  fields: {
    documentId: ph.ID({ required: true }),
    documentTitle: ph.String(),
    protected: ph.Boolean({ required: true }),
    ownerAddress: ph.String(),
  },
});

export const AccessOperationGrant = ph.object("AccessOperationGrant", {
  fields: {
    documentId: ph.ID({ required: true }),
    documentTitle: ph.String(),
    operationType: ph.String({ required: true }),
    userAddress: ph.String({ required: true }),
  },
});

export const AccessMap = ph.object("AccessMap", {
  description:
    'Who has access to what, in one query.\n\nThe host owns the address-to-document relation but exposes it only one\ndocument at a time, or for the calling user alone. Answering "who has access\nto what" from a client therefore cost one request per document — around 1,500\nround trips on a full vault. This reads the same tables server-side.',
  fields: {
    available: ph.Boolean({
      required: true,
      description:
        "False when the Switchboard runs without document permissions enabled: the\ntables do not exist and every list below is empty. Callers should report\nthat authorization is off rather than that nobody has access.",
    }),
    driveGrants: ph.list(ph.ref(AccessGrant, { required: true }), {
      required: true,
      description:
        "Grants on the drive itself. These reach every document by inheritance.",
    }),
    documentGrants: ph.list(ph.ref(AccessGrant, { required: true }), {
      required: true,
      description: "Grants set on individual documents.",
    }),
    protections: ph.list(ph.ref(AccessProtection, { required: true }), {
      required: true,
      description: "Documents carrying their own protection row.",
    }),
    operationGrants: ph.list(ph.ref(AccessOperationGrant, { required: true }), {
      required: true,
      description:
        "Per-operation restrictions. The existence of any row restricts that\noperation on that document to the addresses listed.",
    }),
    distinctAddresses: ph.Int({ required: true }),
    documentsWithOwnGrants: ph.Int({ required: true }),
  },
});
