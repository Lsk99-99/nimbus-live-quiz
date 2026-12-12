package org.nimbus.livequiz.service;

import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

/** Keeps a copy of every accepted question-bank upload in S3. Active only when S3_BUCKET is set. */
@Service
@ConditionalOnExpression("!'${app.s3-bucket:}'.isEmpty()")
public class S3Archive {
    private final S3Client s3;
    private final String bucket;

    public S3Archive(@Value("${app.s3-bucket}") String bucket, @Value("${app.aws-region}") String region) {
        this.bucket = bucket;
        // Credentials come from the EC2 instance role via the default provider chain: no keys in config.
        this.s3 = S3Client.builder().region(Region.of(region)).build();
    }

    public String store(long adminId, long quizId, String filename, byte[] bytes) {
        String safe = filename == null ? "bank" : filename.replaceAll("[^A-Za-z0-9._-]", "_");
        String key = "question-banks/" + adminId + "/" + quizId + "/" + Instant.now().toEpochMilli() + "-" + safe;
        s3.putObject(PutObjectRequest.builder().bucket(bucket).key(key)
                .serverSideEncryption("AES256").build(), RequestBody.fromBytes(bytes));
        return key;
    }
}
