--
-- PostgreSQL database dump
--

\restrict hYYTAaBUIh5kJT6cAZaoffJV1b0mupjUJTmQUJE8cGJg7xrqZC5Xc1kNc25xUNO

-- Dumped from database version 16.15 (Homebrew)
-- Dumped by pg_dump version 16.15 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


ALTER TABLE public.alembic_version OWNER TO postgres;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.audit_logs (
    actor_user_id uuid,
    action character varying(100) NOT NULL,
    entity_type character varying(60) NOT NULL,
    entity_id character varying(64),
    old_values jsonb,
    new_values jsonb,
    ip_address character varying(45),
    user_agent character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid NOT NULL
);


ALTER TABLE public.audit_logs OWNER TO postgres;

--
-- Name: booking_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.booking_items (
    booking_id uuid NOT NULL,
    category_id uuid NOT NULL,
    quantity integer NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    total_price numeric(12,2) NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_booking_item_qty_pos CHECK ((quantity > 0)),
    CONSTRAINT ck_booking_item_total_price_nonneg CHECK ((total_price >= (0)::numeric)),
    CONSTRAINT ck_booking_item_unit_price_nonneg CHECK ((unit_price >= (0)::numeric))
);


ALTER TABLE public.booking_items OWNER TO postgres;

--
-- Name: booking_ref_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.booking_ref_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.booking_ref_seq OWNER TO postgres;

--
-- Name: bookings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.bookings (
    booking_reference character varying(32) NOT NULL,
    event_id uuid NOT NULL,
    customer_name character varying(150) NOT NULL,
    customer_phone character varying(30) NOT NULL,
    customer_email character varying(255),
    customer_city character varying(100),
    status character varying(30) NOT NULL,
    payment_status character varying(30) NOT NULL,
    payment_method character varying(30) NOT NULL,
    subtotal_amount numeric(12,2) NOT NULL,
    discount_amount numeric(12,2) NOT NULL,
    final_amount numeric(12,2) NOT NULL,
    paid_amount numeric(12,2) NOT NULL,
    is_complimentary boolean NOT NULL,
    notes text,
    created_by_id uuid NOT NULL,
    confirmed_by_id uuid,
    confirmed_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancellation_reason text,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_booking_discount_nonneg CHECK ((discount_amount >= (0)::numeric)),
    CONSTRAINT ck_booking_final_nonneg CHECK ((final_amount >= (0)::numeric)),
    CONSTRAINT ck_booking_paid_nonneg CHECK ((paid_amount >= (0)::numeric)),
    CONSTRAINT ck_booking_subtotal_nonneg CHECK ((subtotal_amount >= (0)::numeric))
);


ALTER TABLE public.bookings OWNER TO postgres;

--
-- Name: check_ins; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.check_ins (
    ticket_id uuid,
    event_id uuid,
    scanner_id uuid,
    scanned_by_id uuid NOT NULL,
    result character varying(30) NOT NULL,
    raw_token_prefix character varying(16),
    gate_name character varying(100),
    notes text,
    scanned_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid NOT NULL
);


ALTER TABLE public.check_ins OWNER TO postgres;

--
-- Name: event_announcements; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.event_announcements (
    event_id uuid NOT NULL,
    title character varying(200) NOT NULL,
    content text NOT NULL,
    is_active boolean NOT NULL,
    published_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.event_announcements OWNER TO postgres;

--
-- Name: event_images; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.event_images (
    event_id uuid NOT NULL,
    image_url text NOT NULL,
    caption character varying(255),
    image_type character varying(30) NOT NULL,
    display_order integer NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.event_images OWNER TO postgres;

--
-- Name: events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.events (
    slug character varying(160) NOT NULL,
    name character varying(200) NOT NULL,
    subtitle character varying(300),
    description text NOT NULL,
    about_content text,
    highlights jsonb NOT NULL,
    faqs jsonb NOT NULL,
    event_date date NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    venue_name character varying(200) NOT NULL,
    venue_address text NOT NULL,
    city character varying(100) NOT NULL,
    google_maps_url text,
    google_maps_embed_url text,
    banner_url text,
    organizer_name character varying(150) NOT NULL,
    organizer_phone character varying(30) NOT NULL,
    organizer_whatsapp character varying(30) NOT NULL,
    organizer_email character varying(255) NOT NULL,
    total_capacity integer NOT NULL,
    status character varying(32) NOT NULL,
    is_featured boolean NOT NULL,
    terms_and_conditions text,
    cancellation_policy text,
    privacy_policy text,
    entry_instructions text,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);


ALTER TABLE public.events OWNER TO postgres;

--
-- Name: notification_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notification_logs (
    booking_id uuid NOT NULL,
    ticket_id uuid,
    channel character varying(30) NOT NULL,
    recipient character varying(255) NOT NULL,
    template_name character varying(120),
    subject character varying(255),
    payload jsonb NOT NULL,
    status character varying(30) NOT NULL,
    provider_message_id character varying(255),
    error_message text,
    sent_by_id uuid,
    sent_at timestamp with time zone,
    delivered_at timestamp with time zone,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.notification_logs OWNER TO postgres;

--
-- Name: payments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.payments (
    booking_id uuid NOT NULL,
    amount numeric(12,2) NOT NULL,
    payment_method character varying(30) NOT NULL,
    payment_type character varying(20) NOT NULL,
    reference_number character varying(100),
    notes text,
    recorded_by_id uuid NOT NULL,
    paid_at timestamp with time zone NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_payment_amount_nonneg CHECK ((amount >= (0)::numeric))
);


ALTER TABLE public.payments OWNER TO postgres;

--
-- Name: permissions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.permissions (
    code character varying(100) NOT NULL,
    description text,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.permissions OWNER TO postgres;

--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.refresh_tokens (
    user_id uuid NOT NULL,
    token_hash character varying(64) NOT NULL,
    family_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    replaced_by_id uuid,
    user_agent character varying(255),
    ip_address character varying(45),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid NOT NULL
);


ALTER TABLE public.refresh_tokens OWNER TO postgres;

--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.role_permissions (
    role_id uuid NOT NULL,
    permission_id uuid NOT NULL
);


ALTER TABLE public.role_permissions OWNER TO postgres;

--
-- Name: roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.roles (
    name character varying(50) NOT NULL,
    display_name character varying(100) NOT NULL,
    description text,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.roles OWNER TO postgres;

--
-- Name: scanners; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.scanners (
    name character varying(120) NOT NULL,
    device_identifier character varying(120) NOT NULL,
    event_id uuid,
    assigned_user_id uuid,
    gate_name character varying(100),
    is_active boolean NOT NULL,
    last_active_at timestamp with time zone,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.scanners OWNER TO postgres;

--
-- Name: ticket_categories; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ticket_categories (
    event_id uuid NOT NULL,
    name character varying(100) NOT NULL,
    slug character varying(120) NOT NULL,
    price numeric(12,2) NOT NULL,
    currency character varying(10) NOT NULL,
    description text,
    benefits jsonb NOT NULL,
    total_allocated integer NOT NULL,
    issued_quantity integer NOT NULL,
    status character varying(30) NOT NULL,
    sales_start_at timestamp with time zone,
    sales_end_at timestamp with time zone,
    sort_order integer NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT ck_ticket_category_issued_le_total CHECK ((issued_quantity <= total_allocated)),
    CONSTRAINT ck_ticket_category_issued_nonneg CHECK ((issued_quantity >= 0)),
    CONSTRAINT ck_ticket_category_price_nonneg CHECK ((price >= (0)::numeric)),
    CONSTRAINT ck_ticket_category_total_nonneg CHECK ((total_allocated >= 0))
);


ALTER TABLE public.ticket_categories OWNER TO postgres;

--
-- Name: tickets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.tickets (
    ticket_code character varying(32) NOT NULL,
    booking_id uuid NOT NULL,
    booking_item_id uuid NOT NULL,
    event_id uuid NOT NULL,
    category_id uuid NOT NULL,
    attendee_name character varying(150),
    attendee_phone character varying(30),
    token_hash character varying(64) NOT NULL,
    qr_token_encrypted text NOT NULL,
    status character varying(30) NOT NULL,
    issued_at timestamp with time zone NOT NULL,
    checked_in_at timestamp with time zone,
    checked_in_by_id uuid,
    reissue_count integer NOT NULL,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.tickets OWNER TO postgres;

--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    email character varying(255) NOT NULL,
    full_name character varying(150) NOT NULL,
    phone character varying(30),
    password_hash character varying(255) NOT NULL,
    role_id uuid NOT NULL,
    is_active boolean NOT NULL,
    last_login_at timestamp with time zone,
    id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: booking_items booking_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.booking_items
    ADD CONSTRAINT booking_items_pkey PRIMARY KEY (id);


--
-- Name: bookings bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_pkey PRIMARY KEY (id);


--
-- Name: check_ins check_ins_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.check_ins
    ADD CONSTRAINT check_ins_pkey PRIMARY KEY (id);


--
-- Name: event_announcements event_announcements_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.event_announcements
    ADD CONSTRAINT event_announcements_pkey PRIMARY KEY (id);


--
-- Name: event_images event_images_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.event_images
    ADD CONSTRAINT event_images_pkey PRIMARY KEY (id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: notification_logs notification_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_logs
    ADD CONSTRAINT notification_logs_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (role_id, permission_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: scanners scanners_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.scanners
    ADD CONSTRAINT scanners_pkey PRIMARY KEY (id);


--
-- Name: ticket_categories ticket_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ticket_categories
    ADD CONSTRAINT ticket_categories_pkey PRIMARY KEY (id);


--
-- Name: tickets tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_pkey PRIMARY KEY (id);


--
-- Name: ticket_categories uq_ticket_category_event_slug; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ticket_categories
    ADD CONSTRAINT uq_ticket_category_event_slug UNIQUE (event_id, slug);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: ix_audit_logs_action; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_audit_logs_action ON public.audit_logs USING btree (action);


--
-- Name: ix_audit_logs_actor_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_audit_logs_actor_user_id ON public.audit_logs USING btree (actor_user_id);


--
-- Name: ix_audit_logs_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_audit_logs_created_at ON public.audit_logs USING btree (created_at);


--
-- Name: ix_audit_logs_entity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_audit_logs_entity_id ON public.audit_logs USING btree (entity_id);


--
-- Name: ix_audit_logs_entity_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_audit_logs_entity_type ON public.audit_logs USING btree (entity_type);


--
-- Name: ix_booking_items_booking_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_booking_items_booking_id ON public.booking_items USING btree (booking_id);


--
-- Name: ix_booking_items_category_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_booking_items_category_id ON public.booking_items USING btree (category_id);


--
-- Name: ix_bookings_booking_reference; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_bookings_booking_reference ON public.bookings USING btree (booking_reference);


--
-- Name: ix_bookings_customer_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_bookings_customer_phone ON public.bookings USING btree (customer_phone);


--
-- Name: ix_bookings_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_bookings_event_id ON public.bookings USING btree (event_id);


--
-- Name: ix_bookings_payment_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_bookings_payment_status ON public.bookings USING btree (payment_status);


--
-- Name: ix_bookings_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_bookings_status ON public.bookings USING btree (status);


--
-- Name: ix_check_ins_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_check_ins_event_id ON public.check_ins USING btree (event_id);


--
-- Name: ix_check_ins_result; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_check_ins_result ON public.check_ins USING btree (result);


--
-- Name: ix_check_ins_scanned_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_check_ins_scanned_at ON public.check_ins USING btree (scanned_at);


--
-- Name: ix_check_ins_scanned_by_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_check_ins_scanned_by_id ON public.check_ins USING btree (scanned_by_id);


--
-- Name: ix_check_ins_scanner_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_check_ins_scanner_id ON public.check_ins USING btree (scanner_id);


--
-- Name: ix_check_ins_ticket_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_check_ins_ticket_id ON public.check_ins USING btree (ticket_id);


--
-- Name: ix_event_announcements_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_event_announcements_event_id ON public.event_announcements USING btree (event_id);


--
-- Name: ix_event_images_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_event_images_event_id ON public.event_images USING btree (event_id);


--
-- Name: ix_events_event_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_events_event_date ON public.events USING btree (event_date);


--
-- Name: ix_events_slug; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_events_slug ON public.events USING btree (slug);


--
-- Name: ix_events_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_events_status ON public.events USING btree (status);


--
-- Name: ix_notification_logs_booking_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_notification_logs_booking_id ON public.notification_logs USING btree (booking_id);


--
-- Name: ix_notification_logs_channel; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_notification_logs_channel ON public.notification_logs USING btree (channel);


--
-- Name: ix_notification_logs_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_notification_logs_status ON public.notification_logs USING btree (status);


--
-- Name: ix_payments_booking_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_payments_booking_id ON public.payments USING btree (booking_id);


--
-- Name: ix_permissions_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_permissions_code ON public.permissions USING btree (code);


--
-- Name: ix_refresh_tokens_family_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_refresh_tokens_family_id ON public.refresh_tokens USING btree (family_id);


--
-- Name: ix_refresh_tokens_token_hash; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_refresh_tokens_token_hash ON public.refresh_tokens USING btree (token_hash);


--
-- Name: ix_refresh_tokens_user_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_refresh_tokens_user_id ON public.refresh_tokens USING btree (user_id);


--
-- Name: ix_roles_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_roles_name ON public.roles USING btree (name);


--
-- Name: ix_scanners_device_identifier; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_scanners_device_identifier ON public.scanners USING btree (device_identifier);


--
-- Name: ix_scanners_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_scanners_event_id ON public.scanners USING btree (event_id);


--
-- Name: ix_ticket_categories_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_ticket_categories_event_id ON public.ticket_categories USING btree (event_id);


--
-- Name: ix_ticket_categories_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_ticket_categories_status ON public.ticket_categories USING btree (status);


--
-- Name: ix_tickets_booking_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_tickets_booking_id ON public.tickets USING btree (booking_id);


--
-- Name: ix_tickets_category_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_tickets_category_id ON public.tickets USING btree (category_id);


--
-- Name: ix_tickets_event_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_tickets_event_id ON public.tickets USING btree (event_id);


--
-- Name: ix_tickets_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_tickets_status ON public.tickets USING btree (status);


--
-- Name: ix_tickets_ticket_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_tickets_ticket_code ON public.tickets USING btree (ticket_code);


--
-- Name: ix_tickets_token_hash; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_tickets_token_hash ON public.tickets USING btree (token_hash);


--
-- Name: ix_users_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX ix_users_email ON public.users USING btree (email);


--
-- Name: ix_users_role_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ix_users_role_id ON public.users USING btree (role_id);


--
-- Name: audit_logs audit_logs_actor_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: booking_items booking_items_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.booking_items
    ADD CONSTRAINT booking_items_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE;


--
-- Name: booking_items booking_items_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.booking_items
    ADD CONSTRAINT booking_items_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.ticket_categories(id) ON DELETE RESTRICT;


--
-- Name: bookings bookings_confirmed_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_confirmed_by_id_fkey FOREIGN KEY (confirmed_by_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: bookings bookings_created_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_created_by_id_fkey FOREIGN KEY (created_by_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: bookings bookings_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE RESTRICT;


--
-- Name: check_ins check_ins_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.check_ins
    ADD CONSTRAINT check_ins_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;


--
-- Name: check_ins check_ins_scanned_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.check_ins
    ADD CONSTRAINT check_ins_scanned_by_id_fkey FOREIGN KEY (scanned_by_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: check_ins check_ins_scanner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.check_ins
    ADD CONSTRAINT check_ins_scanner_id_fkey FOREIGN KEY (scanner_id) REFERENCES public.scanners(id) ON DELETE SET NULL;


--
-- Name: check_ins check_ins_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.check_ins
    ADD CONSTRAINT check_ins_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.tickets(id) ON DELETE SET NULL;


--
-- Name: event_announcements event_announcements_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.event_announcements
    ADD CONSTRAINT event_announcements_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: event_images event_images_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.event_images
    ADD CONSTRAINT event_images_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: notification_logs notification_logs_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_logs
    ADD CONSTRAINT notification_logs_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE;


--
-- Name: notification_logs notification_logs_sent_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_logs
    ADD CONSTRAINT notification_logs_sent_by_id_fkey FOREIGN KEY (sent_by_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: notification_logs notification_logs_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_logs
    ADD CONSTRAINT notification_logs_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.tickets(id) ON DELETE SET NULL;


--
-- Name: payments payments_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE;


--
-- Name: payments payments_recorded_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_recorded_by_id_fkey FOREIGN KEY (recorded_by_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- Name: scanners scanners_assigned_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.scanners
    ADD CONSTRAINT scanners_assigned_user_id_fkey FOREIGN KEY (assigned_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: scanners scanners_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.scanners
    ADD CONSTRAINT scanners_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;


--
-- Name: ticket_categories ticket_categories_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ticket_categories
    ADD CONSTRAINT ticket_categories_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: tickets tickets_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE CASCADE;


--
-- Name: tickets tickets_booking_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_booking_item_id_fkey FOREIGN KEY (booking_item_id) REFERENCES public.booking_items(id) ON DELETE CASCADE;


--
-- Name: tickets tickets_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.ticket_categories(id) ON DELETE RESTRICT;


--
-- Name: tickets tickets_checked_in_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_checked_in_by_id_fkey FOREIGN KEY (checked_in_by_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: tickets tickets_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.tickets
    ADD CONSTRAINT tickets_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE RESTRICT;


--
-- Name: users users_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict hYYTAaBUIh5kJT6cAZaoffJV1b0mupjUJTmQUJE8cGJg7xrqZC5Xc1kNc25xUNO

