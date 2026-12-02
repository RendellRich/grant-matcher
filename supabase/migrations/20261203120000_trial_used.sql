-- One free trial per account, for Pro or Consultant (docs/billing.md, "Free trial"). stripe-webhook sets it to true the
-- first time Stripe shows the account's subscription as trialing (or with a trial end), and nothing ever sets it back.
-- Server-only like the rest of the billing columns: the browser roles can read the row but update only `name`.
-- Apply this before deploying the billing function with TRIALS=on.
alter table public.accounts add column if not exists trial_used boolean not null default false;
-- Anyone who has ever had a subscription (any status other than the default 'none') has already had their chance.
update public.accounts set trial_used = true where status <> 'none' or stripe_subscription_id is not null;
