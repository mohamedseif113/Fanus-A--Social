export type FormState = {
  error?: string;
  notice?: string;
  caption?: string;
  ideas?: string[];
  hashtags?: string[];
  alternative?: string;
};

export const emptyFormState: FormState = {};
