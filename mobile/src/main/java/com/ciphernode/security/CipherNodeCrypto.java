package com.ciphernode.security;

import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

final class CipherNodeCryptoJava {
    private static final String AES = "AES";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int TAG_BITS = 128;
    private static final int IV_SIZE_BYTES = 12;
    private static final SecureRandom RANDOM = new SecureRandom();

    private CipherNodeCryptoJava() {
    }

    public static EncryptedPayloadJava encrypt(byte[] plaintext) throws Exception {
        KeyGenerator keyGenerator = KeyGenerator.getInstance(AES);
        keyGenerator.init(256);
        SecretKey key = keyGenerator.generateKey();
        byte[] iv = new byte[IV_SIZE_BYTES];
        RANDOM.nextBytes(iv);

        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
        byte[] ciphertext = cipher.doFinal(plaintext);

        return new EncryptedPayloadJava(ciphertext, key.getEncoded(), iv);
    }

    public static byte[] decrypt(byte[] ciphertext, byte[] key, byte[] iv) throws Exception {
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        SecretKeySpec secretKey = new SecretKeySpec(key, AES);
        cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(TAG_BITS, iv));
        return cipher.doFinal(ciphertext);
    }

    public static final class EncryptedPayloadJava {
        public final byte[] ciphertext;
        public final byte[] key;
        public final byte[] iv;

        public EncryptedPayloadJava(byte[] ciphertext, byte[] key, byte[] iv) {
            this.ciphertext = ciphertext;
            this.key = key;
            this.iv = iv;
        }
    }
}