--
-- PostgreSQL database dump
--

\restrict DyTNfiHiTa57IdlT8lYsMwfiV4t0MMKExFd3CXy5EdqByjMmQFRuwB81PhhW9io

-- Dumped from database version 16.11
-- Dumped by pg_dump version 16.11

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

--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: update_template_timestamp(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_template_timestamp() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


--
-- Name: update_template_upvote_count(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_template_upvote_count() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE TrialTemplate SET upvote_count = upvote_count + 1 WHERE template_id = NEW.template_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE TrialTemplate SET upvote_count = upvote_count - 1 WHERE template_id = OLD.template_id;
    END IF;
    RETURN NULL;
END;
$$;


--
-- Name: update_template_usage_count(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_template_usage_count() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.template_id IS NOT NULL AND (OLD IS NULL OR OLD.template_id IS DISTINCT FROM NEW.template_id) THEN
        UPDATE TrialTemplate SET usage_count = usage_count + 1 WHERE template_id = NEW.template_id;
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: validate_trial_character_ids(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_trial_character_ids() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    trial_game_id INTEGER;
    invalid_chars INTEGER;
BEGIN
    -- Get the game_id for this trial
    SELECT game_id INTO trial_game_id
    FROM TrialSession
    WHERE trial_session_id = NEW.trial_session_id;

    -- If custom_responses contains main_characters, validate them
    IF NEW.custom_responses ? 'main_characters' THEN
        -- Check if any character IDs don't belong to the trial's game
        SELECT COUNT(*) INTO invalid_chars
        FROM jsonb_array_elements_text(
            NEW.custom_responses->'main_characters'->'character_ids'
        ) AS char_id
        WHERE NOT EXISTS (
            SELECT 1 FROM GameCharacter
            WHERE character_id = char_id::INTEGER
            AND game_id = trial_game_id
        );

        IF invalid_chars > 0 THEN
            RAISE EXCEPTION 'Invalid character IDs: Characters must belong to the game % (found % invalid)',
                trial_game_id, invalid_chars;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: FUNCTION validate_trial_character_ids(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.validate_trial_character_ids() IS 'Validates that character IDs in trial signups belong to the correct game';


--
-- Name: validate_university_email(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_university_email() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    uni_domains TEXT[];
BEGIN
    IF NEW.university_email IS NOT NULL AND NEW.uni_id IS NOT NULL THEN
        SELECT email_domains::TEXT[] INTO uni_domains
        FROM University
        WHERE uni_id = NEW.uni_id;

        IF uni_domains IS NULL OR NOT EXISTS (
            SELECT 1
            FROM unnest(uni_domains) AS uni_domain
            WHERE NEW.university_email LIKE '%@' || uni_domain
               OR NEW.university_email LIKE '%@%.' || uni_domain
        ) THEN
            RAISE EXCEPTION 'University email must end with one of the university domains: %', array_to_string(uni_domains, ', ');
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: validate_university_email_domains(character varying[], boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_university_email_domains(domains character varying[], is_open_enrollment boolean) RETURNS boolean
    LANGUAGE sql
    IMMUTABLE
    AS $$
  SELECT
    cardinality(domains) > 0
    AND (
      is_open_enrollment = TRUE
      OR NOT EXISTS (
        SELECT 1
        FROM unnest(domains) AS domain
        WHERE domain !~ '\.(edu|ac\.uk|edu\.au|ac\.nz|ac\.za|edu\.sg|ac\.jp|edu\.cn|ac\.in|edu\.my|ac\.th|edu\.hk|ac\.kr|edu\.tw|ac\.at|edu\.br|ac\.il|edu\.tr|ac\.id|edu\.ph|ac\.ae|edu\.sa|edu\.eg|ac\.ir|edu\.pk|ac\.lk|edu\.bd|ac\.np|edu\.vn|ac\.mw|edu\.ng|ac\.ug|edu\.gh|ac\.ke|edu\.et|ac\.tz|edu\.zm|ac\.zw|edu\.bw|ac\.mz|ac\.ma|edu\.dz|ac\.tn|edu\.jo|ac\.lb|edu\.sy|ac\.iq|edu\.ye|ac\.om|edu\.kw|ac\.qa|edu\.bh|ac\.cy|edu\.mt|ac\.is|edu\.ee|ac\.lv|edu\.lt|ac\.by|edu\.ua|ac\.md|edu\.ge|ac\.am|edu\.az|ac\.kz|edu\.uz|ac\.tm|edu\.kg|ac\.tj|edu\.mn|ac\.fj|edu\.pg|ac\.ws|edu\.to|ac\.vu|edu\.sb|ac\.ki|edu\.tv|ac\.pw|edu\.mh|ac\.fm|edu\.gu|ac\.mp|edu\.as|ac\.vi|edu\.pr|ac\.do|edu\.jm|ac\.tt|edu\.bb|ac\.gd|edu\.lc|ac\.vc|edu\.ag|ac\.kn|edu\.dm|ac\.ms|edu\.vg|ac\.ky|edu\.bz|ac\.gt|edu\.hn|ac\.sv|edu\.ni|ac\.cr|edu\.pa|ac\.co|edu\.ve|ac\.gy|edu\.sr|ac\.gf|edu\.ec|ac\.pe|edu\.bo|ac\.py|edu\.uy|ac\.ar|edu\.cl|ac\.fk|edu\.gs|ac\.sh|edu\.tc|ac\.bm|edu\.gl|ac\.fo|edu\.ax|edu\.fi|ac\.se|edu\.no|ac\.dk|edu\.de|ac\.pl|edu\.cz|ac\.sk|edu\.hu|ac\.ro|edu\.bg|ac\.gr|edu\.mk|edu\.al|ac\.rs|edu\.hr|ac\.si|edu\.ba|edu\.me|ac\.xk)$'
      )
    );
$$;


--
-- Name: sync_university_email_domains(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_university_email_domains() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.email_domains IS NULL OR cardinality(NEW.email_domains) = 0 THEN
    IF NEW.email_domain IS NOT NULL THEN
      NEW.email_domains := ARRAY[LOWER(NEW.email_domain)::VARCHAR(100)];
    END IF;
  ELSE
    NEW.email_domains := ARRAY(
      SELECT normalized_domain
      FROM (
        SELECT LOWER(domain)::VARCHAR(100) AS normalized_domain, MIN(ord) AS first_ord
        FROM unnest(NEW.email_domains) WITH ORDINALITY AS domains(domain, ord)
        WHERE domain IS NOT NULL AND BTRIM(domain) <> ''
        GROUP BY LOWER(domain)::VARCHAR(100)
      ) normalized_domains
      ORDER BY first_ord
    );

    IF NEW.email_domain IS NULL OR BTRIM(NEW.email_domain) = '' THEN
      NEW.email_domain := NEW.email_domains[1];
    END IF;
  END IF;

  IF NEW.email_domain IS NOT NULL THEN
    NEW.email_domain := LOWER(NEW.email_domain);
  END IF;

  IF NEW.email_domains IS NOT NULL AND cardinality(NEW.email_domains) > 0 THEN
    NEW.email_domain := NEW.email_domains[1];
  END IF;

  RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: User; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."User" (
    user_id integer NOT NULL,
    username character varying(50) NOT NULL,
    display_name character varying(100) NOT NULL,
    discord_id character varying(50),
    university_email character varying(255),
    personal_email character varying(255),
    uni_id integer,
    verified boolean DEFAULT false NOT NULL,
    is_alumni boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    avatar_url character varying(500),
    discord_access_token text,
    discord_refresh_token text,
    discord_token_expires_at timestamp without time zone,
    email_verification_code character varying(6),
    email_verification_code_expires_at timestamp without time zone,
    pending_university_email character varying(255),
    pending_personal_email character varying(255),
    is_platform_admin boolean DEFAULT false,
    bio text,
    social_links jsonb DEFAULT '{}'::jsonb,
    real_name text,
    show_real_name boolean DEFAULT false NOT NULL,
    graduation_year smallint,
    course text,
    banner_color character varying(50),
    preferred_playstyle character varying(30),
    CONSTRAINT chk_personal_email_format CHECK (((personal_email IS NULL) OR ((personal_email)::text ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'::text))),
    CONSTRAINT chk_university_email_format CHECK (((university_email)::text ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'::text)),
    CONSTRAINT chk_username_format CHECK (((username)::text ~ '^[a-zA-Z0-9._-]+$'::text))
);


--
-- Name: TABLE "User"; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public."User" IS 'Platform users linked to universities. Users can sign up via Discord OAuth and add university details later.';


--
-- Name: COLUMN "User".discord_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".discord_id IS 'Optional Discord user ID for integration';


--
-- Name: COLUMN "User".university_email; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".university_email IS 'Official university email address (must match university domain)';


--
-- Name: COLUMN "User".personal_email; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".personal_email IS 'Optional personal email address for alternative contact';


--
-- Name: COLUMN "User".verified; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".verified IS 'Whether user has verified their university email';


--
-- Name: COLUMN "User".is_alumni; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".is_alumni IS 'Whether the user is an alumni (graduated student)';


--
-- Name: COLUMN "User".avatar_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".avatar_url IS 'Discord profile picture URL';


--
-- Name: COLUMN "User".discord_access_token; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".discord_access_token IS 'Discord OAuth access token for API calls';


--
-- Name: COLUMN "User".discord_refresh_token; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".discord_refresh_token IS 'Discord OAuth refresh token to get new access tokens';


--
-- Name: COLUMN "User".discord_token_expires_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".discord_token_expires_at IS 'When the current access token expires';


--
-- Name: COLUMN "User".email_verification_code; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".email_verification_code IS 'Temporary 6-digit verification code sent to email';


--
-- Name: COLUMN "User".email_verification_code_expires_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".email_verification_code_expires_at IS 'When the verification code expires (15 minutes)';


--
-- Name: COLUMN "User".pending_university_email; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".pending_university_email IS 'University email pending verification';


--
-- Name: COLUMN "User".pending_personal_email; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".pending_personal_email IS 'Personal email pending verification (optional)';


--
-- Name: COLUMN "User".is_platform_admin; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public."User".is_platform_admin IS 'Platform-wide super admin with full system access';


--
-- Name: User_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."User_user_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: User_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."User_user_id_seq" OWNED BY public."User".user_id;


--
-- Name: adminauditlog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.adminauditlog (
    log_id integer NOT NULL,
    admin_user_id integer,
    action_type character varying(100) NOT NULL,
    target_user_id integer,
    target_uni_id integer,
    action_details jsonb,
    ip_address character varying(50),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE adminauditlog; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.adminauditlog IS 'Comprehensive audit log of all admin actions for security and compliance';


--
-- Name: COLUMN adminauditlog.action_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.adminauditlog.action_type IS 'Type of action (e.g., add_university, promote_admin, demote_president)';


--
-- Name: COLUMN adminauditlog.action_details; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.adminauditlog.action_details IS 'Flexible JSONB field for action-specific metadata';


--
-- Name: adminauditlog_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.adminauditlog_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: adminauditlog_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.adminauditlog_log_id_seq OWNED BY public.adminauditlog.log_id;


--
-- Name: committeeauditlog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.committeeauditlog (
    log_id integer NOT NULL,
    uni_id integer NOT NULL,
    user_id integer NOT NULL,
    action_type character varying(50) NOT NULL,
    target_type character varying(50),
    target_id integer,
    details jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE committeeauditlog; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.committeeauditlog IS 'Audit log of all committee administrative actions';


--
-- Name: COLUMN committeeauditlog.action_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.committeeauditlog.action_type IS 'Type of action: add_member, remove_member, assign_role, add_permission, etc.';


--
-- Name: COLUMN committeeauditlog.target_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.committeeauditlog.target_type IS 'What was affected: user, role, team, permission, etc.';


--
-- Name: COLUMN committeeauditlog.target_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.committeeauditlog.target_id IS 'ID of the affected entity';


--
-- Name: COLUMN committeeauditlog.details; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.committeeauditlog.details IS 'JSON object with additional context about the action';


--
-- Name: committeeauditlog_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.committeeauditlog_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: committeeauditlog_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.committeeauditlog_log_id_seq OWNED BY public.committeeauditlog.log_id;


--
-- Name: committeerole; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.committeerole (
    role_id integer NOT NULL,
    role_name character varying(100) NOT NULL,
    role_order integer DEFAULT 999 NOT NULL,
    role_description text,
    uni_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    discord_role_id character varying(30)
);


--
-- Name: TABLE committeerole; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.committeerole IS 'Committee roles defined per university';


--
-- Name: COLUMN committeerole.role_order; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.committeerole.role_order IS 'Display order (lower numbers = higher priority)';


--
-- Name: committeerole_role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.committeerole_role_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: committeerole_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.committeerole_role_id_seq OWNED BY public.committeerole.role_id;


--
-- Name: committeetask; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.committeetask (
    task_id integer NOT NULL,
    uni_id integer NOT NULL,
    title character varying(200) NOT NULL,
    description text,
    priority character varying(20) DEFAULT 'medium'::character varying NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    assigned_to integer,
    assigned_by integer,
    due_date timestamp without time zone,
    completed_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    assigned_to_role integer,
    CONSTRAINT chk_task_assignment CHECK ((((assigned_to IS NOT NULL) AND (assigned_to_role IS NULL)) OR ((assigned_to IS NULL) AND (assigned_to_role IS NOT NULL)) OR ((assigned_to IS NULL) AND (assigned_to_role IS NULL)))),
    CONSTRAINT chk_task_completion CHECK (((((status)::text = 'completed'::text) AND (completed_at IS NOT NULL)) OR (((status)::text <> 'completed'::text) AND (completed_at IS NULL)))),
    CONSTRAINT chk_task_priority CHECK (((priority)::text = ANY (ARRAY[('low'::character varying)::text, ('medium'::character varying)::text, ('high'::character varying)::text, ('urgent'::character varying)::text]))),
    CONSTRAINT chk_task_status CHECK (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('in_progress'::character varying)::text, ('completed'::character varying)::text, ('cancelled'::character varying)::text])))
);


--
-- Name: COLUMN committeetask.assigned_to_role; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.committeetask.assigned_to_role IS 'Role this task is assigned to (mutually exclusive with assigned_to)';


--
-- Name: committeetask_task_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.committeetask_task_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: committeetask_task_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.committeetask_task_id_seq OWNED BY public.committeetask.task_id;


--
-- Name: game; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.game (
    game_id integer NOT NULL,
    game_name character varying(100) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    team_size integer DEFAULT 5,
    role_config jsonb DEFAULT '{}'::jsonb,
    supports_characters boolean DEFAULT true,
    image_url character varying(500)
);


--
-- Name: TABLE game; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.game IS 'Games supported by the platform';


--
-- Name: COLUMN game.team_size; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.game.team_size IS 'Number of players per team for this game';


--
-- Name: COLUMN game.role_config; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.game.role_config IS 'JSON object mapping role names to required counts per team';


--
-- Name: COLUMN game.supports_characters; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.game.supports_characters IS 'Whether this game has selectable characters/agents/heroes';


--
-- Name: game_game_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.game_game_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: game_game_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.game_game_id_seq OWNED BY public.game.game_id;


--
-- Name: gamecharacter; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gamecharacter (
    character_id integer NOT NULL,
    game_id integer NOT NULL,
    character_name character varying(100) NOT NULL,
    character_type character varying(50),
    icon_url character varying(500),
    is_active boolean DEFAULT true,
    display_order integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    icon_main_url character varying(500)
);


--
-- Name: COLUMN gamecharacter.icon_main_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.gamecharacter.icon_main_url IS 'Alternative icon URL shown when this character is selected as main (primarily for Splatoon weapons)';


--
-- Name: gamecharacter_character_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.gamecharacter_character_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: gamecharacter_character_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.gamecharacter_character_id_seq OWNED BY public.gamecharacter.character_id;


--
-- Name: gamecharacterrole; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gamecharacterrole (
    mapping_id integer NOT NULL,
    game_id integer NOT NULL,
    character_id integer NOT NULL,
    role_name character varying(100) NOT NULL,
    is_primary boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: TABLE gamecharacterrole; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.gamecharacterrole IS 'Global character-to-role mappings for each game';


--
-- Name: gamecharacterrole_mapping_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.gamecharacterrole_mapping_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: gamecharacterrole_mapping_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.gamecharacterrole_mapping_id_seq OWNED BY public.gamecharacterrole.mapping_id;


--
-- Name: gamerank; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gamerank (
    rank_id integer NOT NULL,
    game_id integer NOT NULL,
    rank_name character varying(100) NOT NULL,
    rank_tier character varying(50),
    rank_order integer NOT NULL,
    icon_url text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: TABLE gamerank; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.gamerank IS 'Competitive ranks for each game';


--
-- Name: COLUMN gamerank.rank_order; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.gamerank.rank_order IS 'Numeric order for sorting - higher numbers = higher ranks';


--
-- Name: gamerank_rank_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.gamerank_rank_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: gamerank_rank_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.gamerank_rank_id_seq OWNED BY public.gamerank.rank_id;


--
-- Name: rolepermission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rolepermission (
    permission_id integer NOT NULL,
    role_id integer NOT NULL,
    permission_type character varying(50) NOT NULL,
    game_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    team_id integer
);


--
-- Name: COLUMN rolepermission.team_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.rolepermission.team_id IS 'For team-specific permissions. NULL means applies to all teams (or not team-related)';


--
-- Name: rolepermission_permission_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.rolepermission_permission_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: rolepermission_permission_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.rolepermission_permission_id_seq OWNED BY public.rolepermission.permission_id;


--
-- Name: session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.session (
    sid character varying NOT NULL,
    sess json NOT NULL,
    expire timestamp(6) without time zone NOT NULL
);


--
-- Name: TABLE session; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.session IS 'Express session storage for user authentication';


--
-- Name: taskcomment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.taskcomment (
    comment_id integer NOT NULL,
    task_id integer NOT NULL,
    user_id integer NOT NULL,
    comment text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: taskcomment_comment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.taskcomment_comment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: taskcomment_comment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.taskcomment_comment_id_seq OWNED BY public.taskcomment.comment_id;


--
-- Name: team; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.team (
    team_id integer NOT NULL,
    team_name character varying(100) NOT NULL,
    team_type character varying(50) DEFAULT 'trial'::character varying NOT NULL,
    nse_link character varying(500),
    nuel_link character varying(500),
    uni_id integer NOT NULL,
    game_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    captain_id integer,
    team_rating character varying(10),
    is_casual boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    trial_session_id integer,
    CONSTRAINT chk_nse_link_url CHECK (((nse_link IS NULL) OR ((nse_link)::text ~* '^https?://(www\.)?nationalesports\.com/.*$'::text))),
    CONSTRAINT chk_nuel_link_url CHECK (((nuel_link IS NULL) OR ((nuel_link)::text ~* '^https?://(www\.)?nuel\.co\.uk/.*$'::text))),
    CONSTRAINT team_team_type_check CHECK (((team_type)::text = ANY (ARRAY[('student'::character varying)::text, ('alumni'::character varying)::text])))
);


--
-- Name: TABLE team; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.team IS 'Teams organised by university and game';


--
-- Name: COLUMN team.team_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.team_type IS 'Team type: student (all students) or alumni (contains at least one alumni member)';


--
-- Name: COLUMN team.nse_link; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.nse_link IS 'Optional link to National Student Esports (NSE) team page';


--
-- Name: COLUMN team.nuel_link; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.nuel_link IS 'Optional link to National University Esports League (NUEL) team page';


--
-- Name: COLUMN team.captain_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.captain_id IS 'User ID of the team captain (optional)';


--
-- Name: COLUMN team.team_rating; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.team_rating IS 'Team rating/tier - flexible format: "A", "B", "1", "2", etc. (optional)';


--
-- Name: COLUMN team.is_casual; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.is_casual IS 'Whether this is a casual/non-competitive team';


--
-- Name: COLUMN team.is_active; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.is_active IS 'Soft-delete: FALSE for teams replaced by trial results';


--
-- Name: COLUMN team.trial_session_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.team.trial_session_id IS 'Which trial session created this team (NULL if manually created)';


--
-- Name: team_team_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.team_team_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: team_team_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.team_team_id_seq OWNED BY public.team.team_id;


--
-- Name: teamuser; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.teamuser (
    user_id integer NOT NULL,
    team_id integer NOT NULL,
    joined_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    left_at timestamp without time zone,
    is_active boolean DEFAULT true NOT NULL,
    player_role character varying(50),
    CONSTRAINT chk_tu_active_dates CHECK ((((is_active = true) AND (left_at IS NULL)) OR ((is_active = false) AND (left_at IS NOT NULL)))),
    CONSTRAINT chk_tu_dates CHECK (((left_at IS NULL) OR (left_at > joined_at)))
);


--
-- Name: TABLE teamuser; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.teamuser IS 'Historical tracking of team memberships';


--
-- Name: COLUMN teamuser.joined_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.teamuser.joined_at IS 'Part of PK to allow users to rejoin teams over time';


--
-- Name: COLUMN teamuser.is_active; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.teamuser.is_active IS 'Whether this team membership is currently active';


--
-- Name: COLUMN teamuser.player_role; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.teamuser.player_role IS 'Optional role/position for this player on the team (e.g., Tank, DPS, Support, Mid, Jungle, etc.)';


--
-- Name: templatereport; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.templatereport (
    report_id integer NOT NULL,
    template_id integer NOT NULL,
    reported_by integer NOT NULL,
    reason character varying(50) NOT NULL,
    description text,
    status character varying(20) DEFAULT 'pending'::character varying,
    reviewed_by integer,
    reviewed_at timestamp without time zone,
    admin_notes text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_report_reason CHECK (((reason)::text = ANY (ARRAY[('offensive'::character varying)::text, ('spam'::character varying)::text, ('misleading'::character varying)::text, ('other'::character varying)::text]))),
    CONSTRAINT chk_report_status CHECK (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('reviewed'::character varying)::text, ('actioned'::character varying)::text, ('dismissed'::character varying)::text])))
);


--
-- Name: TABLE templatereport; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.templatereport IS 'User reports of inappropriate templates';


--
-- Name: templatereport_report_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.templatereport_report_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: templatereport_report_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.templatereport_report_id_seq OWNED BY public.templatereport.report_id;


--
-- Name: templateupvote; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.templateupvote (
    upvote_id integer NOT NULL,
    template_id integer NOT NULL,
    user_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: TABLE templateupvote; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.templateupvote IS 'User upvotes for templates (one per user per template)';


--
-- Name: templateupvote_upvote_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.templateupvote_upvote_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: templateupvote_upvote_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.templateupvote_upvote_id_seq OWNED BY public.templateupvote.upvote_id;


--
-- Name: trialcomment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trialcomment (
    comment_id integer NOT NULL,
    signup_id integer NOT NULL,
    user_id integer NOT NULL,
    comment text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: trialcomment_comment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.trialcomment_comment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: trialcomment_comment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.trialcomment_comment_id_seq OWNED BY public.trialcomment.comment_id;


--
-- Name: trialsession; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trialsession (
    trial_session_id integer NOT NULL,
    uni_id integer NOT NULL,
    game_id integer NOT NULL,
    title character varying(200) NOT NULL,
    description text,
    status character varying(20) DEFAULT 'open'::character varying NOT NULL,
    max_signups integer,
    signup_deadline timestamp without time zone,
    created_by integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    started_at timestamp without time zone,
    closed_at timestamp without time zone,
    custom_fields jsonb DEFAULT '[]'::jsonb,
    auto_accept boolean DEFAULT false,
    lobby_state jsonb,
    custom_role_config jsonb,
    template_id integer,
    lobby_count integer DEFAULT 3,
    started_by integer,
    max_rounds integer,
    match_mode character varying(50),
    rank_bias integer DEFAULT 0 NOT NULL,
    discord_category_id character varying(30),
    discord_staging_voice_id character varying(30),
    discord_announcements_channel_id character varying(30),
    CONSTRAINT chk_lobby_count CHECK (((lobby_count IS NULL) OR ((lobby_count >= 1) AND (lobby_count <= 8)))),
    CONSTRAINT chk_max_rounds CHECK (((max_rounds IS NULL) OR ((max_rounds >= 1) AND (max_rounds <= 100)))),
    CONSTRAINT chk_rank_bias CHECK (((rank_bias >= 0) AND (rank_bias <= 100))),
    CONSTRAINT chk_trial_dates CHECK ((((started_at IS NULL) OR (started_at >= created_at)) AND ((closed_at IS NULL) OR (closed_at >= created_at)))),
    CONSTRAINT chk_trial_status CHECK (((status)::text = ANY (ARRAY[('open'::character varying)::text, ('in_progress'::character varying)::text, ('closed'::character varying)::text])))
);


--
-- Name: COLUMN trialsession.custom_fields; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialsession.custom_fields IS 'Array of custom field definitions for this trial. Each field has: {field_id, label, type, required, options}';


--
-- Name: COLUMN trialsession.auto_accept; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialsession.auto_accept IS 'If true, signups are automatically accepted. If false, signups require manual approval.';


--
-- Name: COLUMN trialsession.lobby_state; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialsession.lobby_state IS 'Stores lobby assignments and match state during active trials. Includes lobbies array, current round, and metadata for persistence across page refreshes.';


--
-- Name: COLUMN trialsession.custom_role_config; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialsession.custom_role_config IS 'Per-trial role configuration overriding game default. Format: {"RoleName": count}';


--
-- Name: COLUMN trialsession.lobby_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialsession.lobby_count IS 'Number of lobbies for this trial session (1-8)';


--
-- Name: trialsession_trial_session_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.trialsession_trial_session_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: trialsession_trial_session_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.trialsession_trial_session_id_seq OWNED BY public.trialsession.trial_session_id;


--
-- Name: trialsignup; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trialsignup (
    signup_id integer NOT NULL,
    trial_session_id integer NOT NULL,
    player_name character varying(100) NOT NULL,
    player_email character varying(255) NOT NULL,
    user_id integer,
    in_game_name character varying(100),
    current_rank character varying(100),
    peak_rank character varying(100),
    roles_positions text,
    main_characters text,
    previous_experience text,
    team_experience text,
    availability text,
    preferred_contact character varying(50),
    discord_username character varying(100),
    additional_notes text,
    rating numeric(4,1),
    evaluator_notes text,
    evaluated_by integer,
    evaluated_at timestamp without time zone,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    signed_up_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    custom_responses jsonb DEFAULT '{}'::jsonb,
    pre_trial_rank integer,
    rank_id integer,
    role_ratings jsonb,
    CONSTRAINT chk_signup_email CHECK (((player_email)::text ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'::text)),
    CONSTRAINT chk_signup_rating CHECK (((rating IS NULL) OR ((rating >= (0)::numeric) AND (rating <= (100)::numeric)))),
    CONSTRAINT chk_signup_status CHECK (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('accepted'::character varying)::text, ('rejected'::character varying)::text, ('waitlist'::character varying)::text])))
);


--
-- Name: COLUMN trialsignup.custom_responses; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialsignup.custom_responses IS 'Object mapping field_id to response value for custom fields';


--
-- Name: COLUMN trialsignup.pre_trial_rank; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialsignup.pre_trial_rank IS 'Manual ranking set during pre-trial phase (lower number = higher priority)';


--
-- Name: trialsignup_signup_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.trialsignup_signup_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: trialsignup_signup_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.trialsignup_signup_id_seq OWNED BY public.trialsignup.signup_id;


--
-- Name: trialtemplate; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trialtemplate (
    template_id integer NOT NULL,
    template_name character varying(200) NOT NULL,
    template_description text,
    game_id integer NOT NULL,
    created_by integer NOT NULL,
    custom_fields jsonb DEFAULT '[]'::jsonb,
    custom_role_config jsonb DEFAULT '{}'::jsonb,
    character_role_mappings jsonb,
    settings jsonb DEFAULT '{"version": 1}'::jsonb,
    is_active boolean DEFAULT true,
    is_featured boolean DEFAULT false,
    upvote_count integer DEFAULT 0,
    usage_count integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_template_name_length CHECK (((length((template_name)::text) >= 3) AND (length((template_name)::text) <= 200)))
);


--
-- Name: TABLE trialtemplate; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.trialtemplate IS 'Reusable trial configurations shared across universities';


--
-- Name: COLUMN trialtemplate.custom_fields; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialtemplate.custom_fields IS 'JSON array of custom form fields for trial signup';


--
-- Name: COLUMN trialtemplate.custom_role_config; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialtemplate.custom_role_config IS 'JSON object defining team roles and quantities';


--
-- Name: COLUMN trialtemplate.character_role_mappings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialtemplate.character_role_mappings IS 'JSON object mapping role names to character IDs';


--
-- Name: COLUMN trialtemplate.settings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.trialtemplate.settings IS 'Extensible JSON for future features';


--
-- Name: trialtemplate_template_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.trialtemplate_template_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: trialtemplate_template_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.trialtemplate_template_id_seq OWNED BY public.trialtemplate.template_id;


--
-- Name: university; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.university (
    uni_id integer NOT NULL,
    uni_name character varying(255) NOT NULL,
    email_domain character varying(100) NOT NULL,
    email_domains character varying(100)[] NOT NULL,
    logo_url character varying(500),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    society_name character varying(255),
    url_slug character varying(100) NOT NULL,
    discord_guild_id character varying(30),
    discord_default_category_id character varying(30),
    discord_staging_voice_id character varying(30),
    discord_announcements_channel_id character varying(30),
    discord_linked_at timestamp without time zone,
    discord_linked_by integer,
    discord_verified_role_id character varying(30),
    discord_announcement_channel_ids jsonb DEFAULT '[]'::jsonb,
    open_enrollment boolean DEFAULT false NOT NULL,
    CONSTRAINT chk_email_domains_academic CHECK (public.validate_university_email_domains(email_domains, open_enrollment)),
    CONSTRAINT chk_url_slug_format CHECK ((((url_slug)::text ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::text) AND (length((url_slug)::text) >= 3) AND (length((url_slug)::text) <= 100)))
);


--
-- Name: TABLE university; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.university IS 'Universities participating in the esports platform';


--
-- Name: COLUMN university.email_domain; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.university.email_domain IS 'Academic email domain for student verification (must end with .edu, .ac.uk, .edu.au, etc.)';


--
-- Name: COLUMN university.email_domains; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.university.email_domains IS 'All accepted academic email domains for student verification. Emails may match any full domain or subdomain suffix.';


--
-- Name: COLUMN university.logo_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.university.logo_url IS 'URL to university logo image';


--
-- Name: COLUMN university.society_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.university.society_name IS 'Full name of the esports society (e.g., "University of Portsmouth Esports Society")';


--
-- Name: university_uni_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.university_uni_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: university_uni_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.university_uni_id_seq OWNED BY public.university.uni_id;


--
-- Name: universitymanager; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.universitymanager (
    manager_id integer NOT NULL,
    uni_id integer NOT NULL,
    assigned_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    assigned_by integer,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: TABLE universitymanager; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.universitymanager IS 'Tracks university-specific manager assignments with historical record';


--
-- Name: COLUMN universitymanager.assigned_by; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.universitymanager.assigned_by IS 'Platform admin who assigned this manager';


--
-- Name: usercommitteerole; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usercommitteerole (
    user_id integer NOT NULL,
    role_id integer NOT NULL,
    assigned_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    ended_at timestamp without time zone,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT chk_ucr_active_dates CHECK ((((is_active = true) AND (ended_at IS NULL)) OR ((is_active = false) AND (ended_at IS NOT NULL)))),
    CONSTRAINT chk_ucr_dates CHECK (((ended_at IS NULL) OR (ended_at > assigned_at)))
);


--
-- Name: TABLE usercommitteerole; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.usercommitteerole IS 'Historical tracking of user committee role assignments';


--
-- Name: COLUMN usercommitteerole.assigned_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.usercommitteerole.assigned_at IS 'Part of PK to allow multiple assignments of same role over time';


--
-- Name: COLUMN usercommitteerole.is_active; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.usercommitteerole.is_active IS 'Whether this role assignment is currently active';


--
-- Name: User user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User" ALTER COLUMN user_id SET DEFAULT nextval('public."User_user_id_seq"'::regclass);


--
-- Name: adminauditlog log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adminauditlog ALTER COLUMN log_id SET DEFAULT nextval('public.adminauditlog_log_id_seq'::regclass);


--
-- Name: committeeauditlog log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeeauditlog ALTER COLUMN log_id SET DEFAULT nextval('public.committeeauditlog_log_id_seq'::regclass);


--
-- Name: committeerole role_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeerole ALTER COLUMN role_id SET DEFAULT nextval('public.committeerole_role_id_seq'::regclass);


--
-- Name: committeetask task_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeetask ALTER COLUMN task_id SET DEFAULT nextval('public.committeetask_task_id_seq'::regclass);


--
-- Name: game game_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game ALTER COLUMN game_id SET DEFAULT nextval('public.game_game_id_seq'::regclass);


--
-- Name: gamecharacter character_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacter ALTER COLUMN character_id SET DEFAULT nextval('public.gamecharacter_character_id_seq'::regclass);


--
-- Name: gamecharacterrole mapping_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacterrole ALTER COLUMN mapping_id SET DEFAULT nextval('public.gamecharacterrole_mapping_id_seq'::regclass);


--
-- Name: gamerank rank_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamerank ALTER COLUMN rank_id SET DEFAULT nextval('public.gamerank_rank_id_seq'::regclass);


--
-- Name: rolepermission permission_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rolepermission ALTER COLUMN permission_id SET DEFAULT nextval('public.rolepermission_permission_id_seq'::regclass);


--
-- Name: taskcomment comment_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.taskcomment ALTER COLUMN comment_id SET DEFAULT nextval('public.taskcomment_comment_id_seq'::regclass);


--
-- Name: team team_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team ALTER COLUMN team_id SET DEFAULT nextval('public.team_team_id_seq'::regclass);


--
-- Name: templatereport report_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templatereport ALTER COLUMN report_id SET DEFAULT nextval('public.templatereport_report_id_seq'::regclass);


--
-- Name: templateupvote upvote_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templateupvote ALTER COLUMN upvote_id SET DEFAULT nextval('public.templateupvote_upvote_id_seq'::regclass);


--
-- Name: trialcomment comment_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialcomment ALTER COLUMN comment_id SET DEFAULT nextval('public.trialcomment_comment_id_seq'::regclass);


--
-- Name: trialsession trial_session_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsession ALTER COLUMN trial_session_id SET DEFAULT nextval('public.trialsession_trial_session_id_seq'::regclass);


--
-- Name: trialsignup signup_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsignup ALTER COLUMN signup_id SET DEFAULT nextval('public.trialsignup_signup_id_seq'::regclass);


--
-- Name: trialtemplate template_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialtemplate ALTER COLUMN template_id SET DEFAULT nextval('public.trialtemplate_template_id_seq'::regclass);


--
-- Name: university uni_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.university ALTER COLUMN uni_id SET DEFAULT nextval('public.university_uni_id_seq'::regclass);


--
-- Name: User User_discord_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_discord_id_key" UNIQUE (discord_id);


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (user_id);


--
-- Name: User User_university_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_university_email_key" UNIQUE (university_email);


--
-- Name: User User_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_username_key" UNIQUE (username);


--
-- Name: adminauditlog adminauditlog_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adminauditlog
    ADD CONSTRAINT adminauditlog_pkey PRIMARY KEY (log_id);


--
-- Name: committeeauditlog committeeauditlog_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeeauditlog
    ADD CONSTRAINT committeeauditlog_pkey PRIMARY KEY (log_id);


--
-- Name: committeerole committeerole_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeerole
    ADD CONSTRAINT committeerole_pkey PRIMARY KEY (role_id);


--
-- Name: committeetask committeetask_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeetask
    ADD CONSTRAINT committeetask_pkey PRIMARY KEY (task_id);


--
-- Name: game game_game_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game
    ADD CONSTRAINT game_game_name_key UNIQUE (game_name);


--
-- Name: game game_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game
    ADD CONSTRAINT game_pkey PRIMARY KEY (game_id);


--
-- Name: gamecharacter gamecharacter_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacter
    ADD CONSTRAINT gamecharacter_pkey PRIMARY KEY (character_id);


--
-- Name: gamecharacterrole gamecharacterrole_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacterrole
    ADD CONSTRAINT gamecharacterrole_pkey PRIMARY KEY (mapping_id);


--
-- Name: gamerank gamerank_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamerank
    ADD CONSTRAINT gamerank_pkey PRIMARY KEY (rank_id);


--
-- Name: rolepermission rolepermission_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rolepermission
    ADD CONSTRAINT rolepermission_pkey PRIMARY KEY (permission_id);


--
-- Name: session session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_pkey PRIMARY KEY (sid);


--
-- Name: taskcomment taskcomment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.taskcomment
    ADD CONSTRAINT taskcomment_pkey PRIMARY KEY (comment_id);


--
-- Name: team team_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team
    ADD CONSTRAINT team_pkey PRIMARY KEY (team_id);


--
-- Name: teamuser teamuser_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teamuser
    ADD CONSTRAINT teamuser_pkey PRIMARY KEY (user_id, team_id, joined_at);


--
-- Name: templatereport templatereport_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templatereport
    ADD CONSTRAINT templatereport_pkey PRIMARY KEY (report_id);


--
-- Name: templateupvote templateupvote_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templateupvote
    ADD CONSTRAINT templateupvote_pkey PRIMARY KEY (upvote_id);


--
-- Name: trialcomment trialcomment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialcomment
    ADD CONSTRAINT trialcomment_pkey PRIMARY KEY (comment_id);


--
-- Name: trialsession trialsession_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsession
    ADD CONSTRAINT trialsession_pkey PRIMARY KEY (trial_session_id);


--
-- Name: trialsignup trialsignup_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsignup
    ADD CONSTRAINT trialsignup_pkey PRIMARY KEY (signup_id);


--
-- Name: trialtemplate trialtemplate_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialtemplate
    ADD CONSTRAINT trialtemplate_pkey PRIMARY KEY (template_id);


--
-- Name: university university_email_domain_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.university
    ADD CONSTRAINT university_email_domain_key UNIQUE (email_domain);


--
-- Name: university university_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.university
    ADD CONSTRAINT university_pkey PRIMARY KEY (uni_id);


--
-- Name: universitymanager universitymanager_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.universitymanager
    ADD CONSTRAINT universitymanager_pkey PRIMARY KEY (manager_id, uni_id, assigned_at);


--
-- Name: gamecharacterrole uq_character_role_per_game; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacterrole
    ADD CONSTRAINT uq_character_role_per_game UNIQUE (game_id, character_id, role_name);


--
-- Name: gamecharacter uq_game_character_name; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacter
    ADD CONSTRAINT uq_game_character_name UNIQUE (game_id, character_name);


--
-- Name: gamerank uq_game_rank; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamerank
    ADD CONSTRAINT uq_game_rank UNIQUE (game_id, rank_name, rank_tier);


--
-- Name: templatereport uq_report_user_template; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templatereport
    ADD CONSTRAINT uq_report_user_template UNIQUE (template_id, reported_by);


--
-- Name: committeerole uq_role_name_per_uni; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeerole
    ADD CONSTRAINT uq_role_name_per_uni UNIQUE (uni_id, role_name);


--
-- Name: rolepermission uq_role_permission; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rolepermission
    ADD CONSTRAINT uq_role_permission UNIQUE (role_id, permission_type, game_id, team_id);


--
-- Name: trialsignup uq_signup_email_per_trial; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsignup
    ADD CONSTRAINT uq_signup_email_per_trial UNIQUE (trial_session_id, player_email);


--
-- Name: templateupvote uq_upvote_user_template; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templateupvote
    ADD CONSTRAINT uq_upvote_user_template UNIQUE (template_id, user_id);


--
-- Name: usercommitteerole usercommitteerole_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usercommitteerole
    ADD CONSTRAINT usercommitteerole_pkey PRIMARY KEY (user_id, role_id, assigned_at);


--
-- Name: IDX_session_expire; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_session_expire" ON public.session USING btree (expire);


--
-- Name: idx_audit_action_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_action_type ON public.adminauditlog USING btree (action_type);


--
-- Name: idx_audit_admin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_admin ON public.adminauditlog USING btree (admin_user_id);


--
-- Name: idx_audit_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_created ON public.adminauditlog USING btree (created_at DESC);


--
-- Name: idx_audit_target_uni; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_target_uni ON public.adminauditlog USING btree (target_uni_id);


--
-- Name: idx_audit_target_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_target_user ON public.adminauditlog USING btree (target_user_id);


--
-- Name: idx_charrole_character; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_charrole_character ON public.gamecharacterrole USING btree (character_id);


--
-- Name: idx_charrole_game; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_charrole_game ON public.gamecharacterrole USING btree (game_id);


--
-- Name: idx_charrole_primary; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_charrole_primary ON public.gamecharacterrole USING btree (game_id, is_primary) WHERE (is_primary = true);


--
-- Name: idx_charrole_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_charrole_role ON public.gamecharacterrole USING btree (game_id, role_name);


--
-- Name: idx_committee_audit_action_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_audit_action_type ON public.committeeauditlog USING btree (action_type);


--
-- Name: idx_committee_audit_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_audit_created_at ON public.committeeauditlog USING btree (created_at DESC);


--
-- Name: idx_committee_audit_target; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_audit_target ON public.committeeauditlog USING btree (target_type, target_id);


--
-- Name: idx_committee_audit_uni_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_audit_uni_id ON public.committeeauditlog USING btree (uni_id);


--
-- Name: idx_committee_audit_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_audit_user_id ON public.committeeauditlog USING btree (user_id);


--
-- Name: idx_committeerole_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committeerole_order ON public.committeerole USING btree (uni_id, role_order);


--
-- Name: idx_committeerole_uni_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committeerole_uni_id ON public.committeerole USING btree (uni_id);


--
-- Name: idx_committeetask_assigned_to; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committeetask_assigned_to ON public.committeetask USING btree (assigned_to) WHERE (assigned_to IS NOT NULL);


--
-- Name: idx_committeetask_due_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committeetask_due_date ON public.committeetask USING btree (due_date) WHERE (due_date IS NOT NULL);


--
-- Name: idx_committeetask_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committeetask_status ON public.committeetask USING btree (status);


--
-- Name: idx_committeetask_uni; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committeetask_uni ON public.committeetask USING btree (uni_id);


--
-- Name: idx_gamechar_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gamechar_active ON public.gamecharacter USING btree (game_id, is_active) WHERE (is_active = true);


--
-- Name: idx_gamechar_game; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gamechar_game ON public.gamecharacter USING btree (game_id);


--
-- Name: idx_gamerank_game; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gamerank_game ON public.gamerank USING btree (game_id);


--
-- Name: idx_gamerank_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_gamerank_order ON public.gamerank USING btree (game_id, rank_order);


--
-- Name: idx_one_active_trial_per_game; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_one_active_trial_per_game ON public.trialsession USING btree (uni_id, game_id) WHERE ((status)::text <> 'closed'::text);


--
-- Name: idx_report_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_report_created ON public.templatereport USING btree (created_at DESC);


--
-- Name: idx_report_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_report_status ON public.templatereport USING btree (status) WHERE ((status)::text = 'pending'::text);


--
-- Name: idx_report_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_report_template ON public.templatereport USING btree (template_id);


--
-- Name: idx_rolepermission_game; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rolepermission_game ON public.rolepermission USING btree (game_id) WHERE (game_id IS NOT NULL);


--
-- Name: idx_rolepermission_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rolepermission_role ON public.rolepermission USING btree (role_id);


--
-- Name: idx_rolepermission_team; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rolepermission_team ON public.rolepermission USING btree (team_id) WHERE (team_id IS NOT NULL);


--
-- Name: idx_rolepermission_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_rolepermission_type ON public.rolepermission USING btree (permission_type);


--
-- Name: idx_signup_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_email ON public.trialsignup USING btree (player_email);


--
-- Name: idx_signup_pre_trial_rank; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_pre_trial_rank ON public.trialsignup USING btree (trial_session_id, pre_trial_rank) WHERE (pre_trial_rank IS NOT NULL);


--
-- Name: idx_signup_rating; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_rating ON public.trialsignup USING btree (rating) WHERE (rating IS NOT NULL);


--
-- Name: idx_signup_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_status ON public.trialsignup USING btree (status);


--
-- Name: idx_signup_timestamp; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_timestamp ON public.trialsignup USING btree (signed_up_at DESC);


--
-- Name: idx_signup_trial; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_trial ON public.trialsignup USING btree (trial_session_id);


--
-- Name: idx_signup_trial_status_rating; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_trial_status_rating ON public.trialsignup USING btree (trial_session_id, status, rating);


--
-- Name: idx_signup_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_signup_user ON public.trialsignup USING btree (user_id) WHERE (user_id IS NOT NULL);


--
-- Name: idx_task_assigned_role; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_assigned_role ON public.committeetask USING btree (assigned_to_role);


--
-- Name: idx_taskcomment_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_taskcomment_created ON public.taskcomment USING btree (created_at DESC);


--
-- Name: idx_taskcomment_task; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_taskcomment_task ON public.taskcomment USING btree (task_id);


--
-- Name: idx_team_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_active ON public.team USING btree (uni_id, game_id) WHERE (is_active = true);


--
-- Name: idx_team_captain_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_captain_id ON public.team USING btree (captain_id);


--
-- Name: idx_team_game_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_game_id ON public.team USING btree (game_id);


--
-- Name: idx_team_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_type ON public.team USING btree (team_type);


--
-- Name: idx_team_uni_game; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_uni_game ON public.team USING btree (uni_id, game_id);


--
-- Name: idx_team_uni_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_team_uni_id ON public.team USING btree (uni_id);


--
-- Name: idx_template_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_template_active ON public.trialtemplate USING btree (is_active) WHERE (is_active = true);


--
-- Name: idx_template_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_template_created ON public.trialtemplate USING btree (created_at DESC);


--
-- Name: idx_template_creator; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_template_creator ON public.trialtemplate USING btree (created_by);


--
-- Name: idx_template_featured; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_template_featured ON public.trialtemplate USING btree (is_featured) WHERE (is_featured = true);


--
-- Name: idx_template_game; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_template_game ON public.trialtemplate USING btree (game_id);


--
-- Name: idx_template_upvotes; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_template_upvotes ON public.trialtemplate USING btree (upvote_count DESC);


--
-- Name: idx_template_usage; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_template_usage ON public.trialtemplate USING btree (usage_count DESC);


--
-- Name: idx_trial_comment_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trial_comment_created ON public.trialcomment USING btree (created_at DESC);


--
-- Name: idx_trial_comment_signup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trial_comment_signup ON public.trialcomment USING btree (signup_id);


--
-- Name: idx_trial_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trial_created_at ON public.trialsession USING btree (created_at DESC);


--
-- Name: idx_trial_lobby_state; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trial_lobby_state ON public.trialsession USING btree (trial_session_id) WHERE ((lobby_state IS NOT NULL) AND ((status)::text = 'in_progress'::text));


--
-- Name: idx_trial_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trial_status ON public.trialsession USING btree (status);


--
-- Name: idx_trial_template; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trial_template ON public.trialsession USING btree (template_id) WHERE (template_id IS NOT NULL);


--
-- Name: idx_trial_uni_game; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trial_uni_game ON public.trialsession USING btree (uni_id, game_id);


--
-- Name: idx_trialsignup_rank; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trialsignup_rank ON public.trialsignup USING btree (rank_id) WHERE (rank_id IS NOT NULL);


--
-- Name: idx_tu_is_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tu_is_active ON public.teamuser USING btree (team_id, is_active) WHERE (is_active = true);


--
-- Name: idx_tu_joined_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tu_joined_at ON public.teamuser USING btree (joined_at DESC);


--
-- Name: idx_tu_team_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tu_team_id ON public.teamuser USING btree (team_id);


--
-- Name: idx_tu_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tu_user_id ON public.teamuser USING btree (user_id);


--
-- Name: idx_ucr_assigned_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ucr_assigned_at ON public.usercommitteerole USING btree (assigned_at DESC);


--
-- Name: idx_ucr_is_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ucr_is_active ON public.usercommitteerole USING btree (user_id, is_active) WHERE (is_active = true);


--
-- Name: idx_ucr_role_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ucr_role_id ON public.usercommitteerole USING btree (role_id);


--
-- Name: idx_ucr_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ucr_user_id ON public.usercommitteerole USING btree (user_id);


--
-- Name: idx_univ_manager_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_univ_manager_active ON public.universitymanager USING btree (manager_id, uni_id) WHERE (is_active = true);


--
-- Name: idx_univ_manager_uni; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_univ_manager_uni ON public.universitymanager USING btree (uni_id) WHERE (is_active = true);


--
-- Name: idx_university_discord_guild; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_university_discord_guild ON public.university USING btree (discord_guild_id) WHERE (discord_guild_id IS NOT NULL);


--
-- Name: idx_university_url_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_university_url_slug ON public.university USING btree (url_slug);


--
-- Name: idx_upvote_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_upvote_user ON public.templateupvote USING btree (user_id);


--
-- Name: idx_user_alumni; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_alumni ON public."User" USING btree (uni_id, is_alumni);


--
-- Name: idx_user_discord_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_discord_id ON public."User" USING btree (discord_id) WHERE (discord_id IS NOT NULL);


--
-- Name: idx_user_is_alumni; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_is_alumni ON public."User" USING btree (is_alumni);


--
-- Name: idx_user_platform_admin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_platform_admin ON public."User" USING btree (is_platform_admin) WHERE (is_platform_admin = true);


--
-- Name: idx_user_uni_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_uni_id ON public."User" USING btree (uni_id);


--
-- Name: idx_user_university_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_university_email ON public."User" USING btree (university_email);


--
-- Name: idx_user_verified; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_verified ON public."User" USING btree (verified) WHERE (verified = true);


--
-- Name: uq_team_name_per_uni_game_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_team_name_per_uni_game_active ON public.team USING btree (uni_id, game_id, team_name) WHERE (is_active = true);


--
-- Name: trialtemplate trg_update_template_timestamp; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_update_template_timestamp BEFORE UPDATE ON public.trialtemplate FOR EACH ROW EXECUTE FUNCTION public.update_template_timestamp();


--
-- Name: templateupvote trg_update_template_upvote_count; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_update_template_upvote_count AFTER INSERT OR DELETE ON public.templateupvote FOR EACH ROW EXECUTE FUNCTION public.update_template_upvote_count();


--
-- Name: trialsession trg_update_template_usage_count; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_update_template_usage_count AFTER INSERT OR UPDATE OF template_id ON public.trialsession FOR EACH ROW EXECUTE FUNCTION public.update_template_usage_count();


--
-- Name: trialsignup trg_validate_trial_characters; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_validate_trial_characters BEFORE INSERT OR UPDATE ON public.trialsignup FOR EACH ROW EXECUTE FUNCTION public.validate_trial_character_ids();


--
-- Name: TRIGGER trg_validate_trial_characters ON trialsignup; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TRIGGER trg_validate_trial_characters ON public.trialsignup IS 'Ensures character selections match the trial game before insert/update';


--
-- Name: User trg_validate_university_email; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_validate_university_email BEFORE INSERT OR UPDATE OF university_email, uni_id ON public."User" FOR EACH ROW EXECUTE FUNCTION public.validate_university_email();


--
-- Name: university trg_sync_university_email_domains; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_sync_university_email_domains BEFORE INSERT OR UPDATE OF email_domain, email_domains ON public.university FOR EACH ROW EXECUTE FUNCTION public.sync_university_email_domains();


--
-- Name: committeetask committeetask_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeetask
    ADD CONSTRAINT committeetask_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: committeetask committeetask_assigned_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeetask
    ADD CONSTRAINT committeetask_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: committeetask committeetask_uni_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeetask
    ADD CONSTRAINT committeetask_uni_id_fkey FOREIGN KEY (uni_id) REFERENCES public.university(uni_id) ON DELETE CASCADE;


--
-- Name: adminauditlog fk_audit_admin; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adminauditlog
    ADD CONSTRAINT fk_audit_admin FOREIGN KEY (admin_user_id) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: adminauditlog fk_audit_target_uni; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adminauditlog
    ADD CONSTRAINT fk_audit_target_uni FOREIGN KEY (target_uni_id) REFERENCES public.university(uni_id) ON DELETE SET NULL;


--
-- Name: adminauditlog fk_audit_target_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.adminauditlog
    ADD CONSTRAINT fk_audit_target_user FOREIGN KEY (target_user_id) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: committeeauditlog fk_audit_uni; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeeauditlog
    ADD CONSTRAINT fk_audit_uni FOREIGN KEY (uni_id) REFERENCES public.university(uni_id) ON DELETE CASCADE;


--
-- Name: committeeauditlog fk_audit_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeeauditlog
    ADD CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: gamecharacterrole fk_charrole_character; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacterrole
    ADD CONSTRAINT fk_charrole_character FOREIGN KEY (character_id) REFERENCES public.gamecharacter(character_id) ON DELETE CASCADE;


--
-- Name: gamecharacterrole fk_charrole_game; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacterrole
    ADD CONSTRAINT fk_charrole_game FOREIGN KEY (game_id) REFERENCES public.game(game_id) ON DELETE CASCADE;


--
-- Name: trialcomment fk_comment_signup; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialcomment
    ADD CONSTRAINT fk_comment_signup FOREIGN KEY (signup_id) REFERENCES public.trialsignup(signup_id) ON DELETE CASCADE;


--
-- Name: trialcomment fk_comment_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialcomment
    ADD CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: gamecharacter fk_gamechar_game; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamecharacter
    ADD CONSTRAINT fk_gamechar_game FOREIGN KEY (game_id) REFERENCES public.game(game_id) ON DELETE CASCADE;


--
-- Name: universitymanager fk_manager_assigned_by; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.universitymanager
    ADD CONSTRAINT fk_manager_assigned_by FOREIGN KEY (assigned_by) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: universitymanager fk_manager_university; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.universitymanager
    ADD CONSTRAINT fk_manager_university FOREIGN KEY (uni_id) REFERENCES public.university(uni_id) ON DELETE CASCADE;


--
-- Name: universitymanager fk_manager_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.universitymanager
    ADD CONSTRAINT fk_manager_user FOREIGN KEY (manager_id) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: templatereport fk_report_reviewer; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templatereport
    ADD CONSTRAINT fk_report_reviewer FOREIGN KEY (reviewed_by) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: templatereport fk_report_template; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templatereport
    ADD CONSTRAINT fk_report_template FOREIGN KEY (template_id) REFERENCES public.trialtemplate(template_id) ON DELETE CASCADE;


--
-- Name: templatereport fk_report_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templatereport
    ADD CONSTRAINT fk_report_user FOREIGN KEY (reported_by) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: committeerole fk_role_university; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeerole
    ADD CONSTRAINT fk_role_university FOREIGN KEY (uni_id) REFERENCES public.university(uni_id) ON DELETE CASCADE;


--
-- Name: trialsignup fk_signup_evaluator; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsignup
    ADD CONSTRAINT fk_signup_evaluator FOREIGN KEY (evaluated_by) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: trialsignup fk_signup_trial; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsignup
    ADD CONSTRAINT fk_signup_trial FOREIGN KEY (trial_session_id) REFERENCES public.trialsession(trial_session_id) ON DELETE CASCADE;


--
-- Name: trialsignup fk_signup_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsignup
    ADD CONSTRAINT fk_signup_user FOREIGN KEY (user_id) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: committeetask fk_task_assigned_role; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committeetask
    ADD CONSTRAINT fk_task_assigned_role FOREIGN KEY (assigned_to_role) REFERENCES public.committeerole(role_id) ON DELETE SET NULL;


--
-- Name: team fk_team_captain; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team
    ADD CONSTRAINT fk_team_captain FOREIGN KEY (captain_id) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: team fk_team_game; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team
    ADD CONSTRAINT fk_team_game FOREIGN KEY (game_id) REFERENCES public.game(game_id) ON DELETE CASCADE;


--
-- Name: team fk_team_trial; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team
    ADD CONSTRAINT fk_team_trial FOREIGN KEY (trial_session_id) REFERENCES public.trialsession(trial_session_id) ON DELETE SET NULL;


--
-- Name: team fk_team_university; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.team
    ADD CONSTRAINT fk_team_university FOREIGN KEY (uni_id) REFERENCES public.university(uni_id) ON DELETE CASCADE;


--
-- Name: trialtemplate fk_template_creator; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialtemplate
    ADD CONSTRAINT fk_template_creator FOREIGN KEY (created_by) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: trialtemplate fk_template_game; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialtemplate
    ADD CONSTRAINT fk_template_game FOREIGN KEY (game_id) REFERENCES public.game(game_id) ON DELETE CASCADE;


--
-- Name: trialsession fk_trial_creator; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsession
    ADD CONSTRAINT fk_trial_creator FOREIGN KEY (created_by) REFERENCES public."User"(user_id) ON DELETE SET NULL;


--
-- Name: trialsession fk_trial_game; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsession
    ADD CONSTRAINT fk_trial_game FOREIGN KEY (game_id) REFERENCES public.game(game_id) ON DELETE CASCADE;


--
-- Name: trialsession fk_trial_template; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsession
    ADD CONSTRAINT fk_trial_template FOREIGN KEY (template_id) REFERENCES public.trialtemplate(template_id) ON DELETE SET NULL;


--
-- Name: trialsession fk_trial_uni; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsession
    ADD CONSTRAINT fk_trial_uni FOREIGN KEY (uni_id) REFERENCES public.university(uni_id) ON DELETE CASCADE;


--
-- Name: teamuser fk_tu_team; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teamuser
    ADD CONSTRAINT fk_tu_team FOREIGN KEY (team_id) REFERENCES public.team(team_id) ON DELETE CASCADE;


--
-- Name: teamuser fk_tu_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teamuser
    ADD CONSTRAINT fk_tu_user FOREIGN KEY (user_id) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: usercommitteerole fk_ucr_role; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usercommitteerole
    ADD CONSTRAINT fk_ucr_role FOREIGN KEY (role_id) REFERENCES public.committeerole(role_id) ON DELETE CASCADE;


--
-- Name: usercommitteerole fk_ucr_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usercommitteerole
    ADD CONSTRAINT fk_ucr_user FOREIGN KEY (user_id) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: templateupvote fk_upvote_template; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templateupvote
    ADD CONSTRAINT fk_upvote_template FOREIGN KEY (template_id) REFERENCES public.trialtemplate(template_id) ON DELETE CASCADE;


--
-- Name: templateupvote fk_upvote_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templateupvote
    ADD CONSTRAINT fk_upvote_user FOREIGN KEY (user_id) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: User fk_user_university; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT fk_user_university FOREIGN KEY (uni_id) REFERENCES public.university(uni_id) ON DELETE CASCADE;


--
-- Name: gamerank gamerank_game_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gamerank
    ADD CONSTRAINT gamerank_game_id_fkey FOREIGN KEY (game_id) REFERENCES public.game(game_id) ON DELETE CASCADE;


--
-- Name: rolepermission rolepermission_game_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rolepermission
    ADD CONSTRAINT rolepermission_game_id_fkey FOREIGN KEY (game_id) REFERENCES public.game(game_id) ON DELETE CASCADE;


--
-- Name: rolepermission rolepermission_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rolepermission
    ADD CONSTRAINT rolepermission_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.committeerole(role_id) ON DELETE CASCADE;


--
-- Name: rolepermission rolepermission_team_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rolepermission
    ADD CONSTRAINT rolepermission_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.team(team_id) ON DELETE CASCADE;


--
-- Name: taskcomment taskcomment_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.taskcomment
    ADD CONSTRAINT taskcomment_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.committeetask(task_id) ON DELETE CASCADE;


--
-- Name: taskcomment taskcomment_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.taskcomment
    ADD CONSTRAINT taskcomment_user_id_fkey FOREIGN KEY (user_id) REFERENCES public."User"(user_id) ON DELETE CASCADE;


--
-- Name: trialsession trialsession_started_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsession
    ADD CONSTRAINT trialsession_started_by_fkey FOREIGN KEY (started_by) REFERENCES public."User"(user_id);


--
-- Name: trialsignup trialsignup_rank_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trialsignup
    ADD CONSTRAINT trialsignup_rank_id_fkey FOREIGN KEY (rank_id) REFERENCES public.gamerank(rank_id);


--
-- Name: university university_discord_linked_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.university
    ADD CONSTRAINT university_discord_linked_by_fkey FOREIGN KEY (discord_linked_by) REFERENCES public."User"(user_id);


-- ============================================================================
-- University Public Profile Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.universitypageconfig (
  uni_id          INTEGER PRIMARY KEY REFERENCES public.university(uni_id) ON DELETE CASCADE,
  hero_title      VARCHAR(200),
  hero_subtitle   VARCHAR(500),
  hero_image_url  VARCHAR(500),
  about_text      TEXT,
  accent_color    VARCHAR(7),
  bg_color        VARCHAR(7),
  card_color      VARCHAR(7),
  text_color      VARCHAR(7),
  discord_widget_url VARCHAR(500),
  left_sidebar_width  INT DEFAULT 320,
  right_sidebar_width INT DEFAULT 320,
  social_links    JSONB DEFAULT '{}',
  teams_visibility JSONB DEFAULT '{}',
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS public.universitypagesection (
  section_id   SERIAL PRIMARY KEY,
  uni_id       INTEGER NOT NULL REFERENCES public.university(uni_id) ON DELETE CASCADE,
  section_type VARCHAR(50) NOT NULL CHECK (section_type IN ('hero','teams_grid','achievement_list','events_feed','rich_text','custom_image','discord_widget','discord_announcements','committee_grid')),
  position     INTEGER NOT NULL DEFAULT 0,
  is_visible   BOOLEAN NOT NULL DEFAULT TRUE,
  config       JSONB DEFAULT '{}',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_unipagesection_uni ON public.universitypagesection(uni_id, position);

CREATE TABLE IF NOT EXISTS public.universityachievement (
  achievement_id SERIAL PRIMARY KEY,
  uni_id         INTEGER NOT NULL REFERENCES public.university(uni_id) ON DELETE CASCADE,
  competition    VARCHAR(100) NOT NULL,
  game_id        INTEGER REFERENCES public.game(game_id) ON DELETE SET NULL,
  season         VARCHAR(50),
  placement      VARCHAR(50) NOT NULL,
  team_name      VARCHAR(100),
  team_id        INTEGER REFERENCES public.team(team_id) ON DELETE SET NULL,
  link_url       VARCHAR(500),
  display_order  INTEGER NOT NULL DEFAULT 0,
  is_visible     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS public.universityevent (
  event_id    SERIAL PRIMARY KEY,
  uni_id      INTEGER NOT NULL REFERENCES public.university(uni_id) ON DELETE CASCADE,
  title       VARCHAR(200) NOT NULL,
  description TEXT,
  event_date  TIMESTAMP NOT NULL,
  end_date    TIMESTAMP,
  location    VARCHAR(200),
  game_id     INTEGER REFERENCES public.game(game_id) ON DELETE SET NULL,
  event_type  VARCHAR(20) NOT NULL DEFAULT 'event' CHECK (event_type IN ('event','tournament','social','tryout')),
  link_url    VARCHAR(500),
  is_visible  BOOLEAN NOT NULL DEFAULT TRUE,
  created_by  INTEGER REFERENCES public."User"(user_id) ON DELETE SET NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  discord_event_id   VARCHAR(30),
  discord_event_sync BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.universityarticle (
  article_id      SERIAL PRIMARY KEY,
  uni_id          INTEGER NOT NULL REFERENCES public.university(uni_id) ON DELETE CASCADE,
  title           VARCHAR(300) NOT NULL,
  slug            VARCHAR(300) NOT NULL,
  content         TEXT,
  cover_image_url VARCHAR(500),
  author_id       INTEGER REFERENCES public."User"(user_id) ON DELETE SET NULL,
  is_published    BOOLEAN NOT NULL DEFAULT FALSE,
  published_at    TIMESTAMP,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT uq_article_slug_per_uni UNIQUE (uni_id, slug)
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_unievent_updated_at') THEN
    CREATE TRIGGER trg_unievent_updated_at BEFORE UPDATE ON public.universityevent FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_uniarticle_updated_at') THEN
    CREATE TRIGGER trg_uniarticle_updated_at BEFORE UPDATE ON public.universityarticle FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_unipageconfig_updated_at') THEN
    CREATE TRIGGER trg_unipageconfig_updated_at BEFORE UPDATE ON public.universitypageconfig FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

-- ============================================================================
-- Discord Advanced Features
-- ============================================================================

ALTER TABLE public.university
  ADD COLUMN IF NOT EXISTS discord_verified_role_id   VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_announcement_channel_ids JSONB DEFAULT '[]';

ALTER TABLE public.committeerole
  ADD COLUMN IF NOT EXISTS discord_role_id VARCHAR(30);

ALTER TABLE public.universityevent
  ADD COLUMN IF NOT EXISTS discord_event_id   VARCHAR(30),
  ADD COLUMN IF NOT EXISTS discord_event_sync BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.discord_hidden_message (
  id           SERIAL PRIMARY KEY,
  uni_id       INTEGER NOT NULL REFERENCES public.university(uni_id) ON DELETE CASCADE,
  channel_id   VARCHAR(30) NOT NULL,
  message_id   VARCHAR(30) NOT NULL,
  hidden_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(uni_id, message_id)
);

-- ============================================================================
-- Scrims and Exhibition Matches (Migration 045)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.scrim_request (
  request_id   SERIAL PRIMARY KEY,
  team_id      INTEGER NOT NULL REFERENCES public.team(team_id) ON DELETE CASCADE,
  uni_id       INTEGER NOT NULL REFERENCES public.university(uni_id) ON DELETE CASCADE,
  game_id      INTEGER NOT NULL REFERENCES public.game(game_id),
  match_type   VARCHAR(20) NOT NULL CHECK (match_type IN ('scrim','exhibition')),
  message      TEXT,
  scheduled_at TIMESTAMP,
  status       VARCHAR(20) NOT NULL DEFAULT 'open'
               CHECK (status IN ('open','accepted','cancelled')),
  created_by   INTEGER NOT NULL REFERENCES public."User"(user_id),
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.scrim_match (
  match_id            SERIAL PRIMARY KEY,
  challenger_team_id  INTEGER NOT NULL REFERENCES public.team(team_id) ON DELETE CASCADE,
  challenged_team_id  INTEGER NOT NULL REFERENCES public.team(team_id) ON DELETE CASCADE,
  game_id             INTEGER NOT NULL REFERENCES public.game(game_id),
  match_type          VARCHAR(20) NOT NULL CHECK (match_type IN ('scrim','exhibition')),
  scheduled_at        TIMESTAMP,
  status              VARCHAR(20) NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','accepted','declined','completed','cancelled')),
  notes               TEXT,
  request_id          INTEGER REFERENCES public.scrim_request(request_id) ON DELETE SET NULL,
  created_by          INTEGER NOT NULL REFERENCES public."User"(user_id),
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.scrim_result (
  result_id      SERIAL PRIMARY KEY,
  match_id       INTEGER NOT NULL REFERENCES public.scrim_match(match_id) ON DELETE CASCADE,
  winner_team_id INTEGER REFERENCES public.team(team_id) ON DELETE SET NULL,
  score          VARCHAR(50),
  notes          TEXT,
  recorded_by    INTEGER NOT NULL REFERENCES public."User"(user_id),
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scrim_request_game    ON public.scrim_request(game_id);
CREATE INDEX IF NOT EXISTS idx_scrim_request_status  ON public.scrim_request(status);
CREATE INDEX IF NOT EXISTS idx_scrim_match_challenger ON public.scrim_match(challenger_team_id);
CREATE INDEX IF NOT EXISTS idx_scrim_match_challenged ON public.scrim_match(challenged_team_id);
CREATE INDEX IF NOT EXISTS idx_scrim_result_match    ON public.scrim_result(match_id);

--
-- PostgreSQL database dump complete
--

\unrestrict DyTNfiHiTa57IdlT8lYsMwfiV4t0MMKExFd3CXy5EdqByjMmQFRuwB81PhhW9io
