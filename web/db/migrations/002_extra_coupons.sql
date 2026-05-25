-- People added by name only (camera crew, staff) have no date of birth, so nobody can claim their coupon online.
alter table participants alter column dob_hmac drop not null;
