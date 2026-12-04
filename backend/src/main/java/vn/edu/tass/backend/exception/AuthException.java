package vn.edu.tass.backend.exception;

import org.springframework.http.HttpStatus;

/** Stable errors for authentication, session lifecycle, and account self-service rules. */
public class AuthException extends RuntimeException {
    private final HttpStatus status;
    private final String code;

    public AuthException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}
